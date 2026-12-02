import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

test('fallback does not retry quota-limited or busy models before their cooldown expires', () => {
  const dir = mkdtempSync(join(tmpdir(), 'a24-fallback-'));
  const main = join(dir, 'main.mts');
  writeFileSync(main, `
    import { generateJSON } from ${JSON.stringify(pathToFileURL(resolve('lib/llm.ts')).href)};
    import * as z from ${JSON.stringify(pathToFileURL(resolve('node_modules/zod/v4/index.js')).href)};
    const calls = [];
    let healthyCalls = 0;
    globalThis.fetch = async (_url, init) => {
      const model = JSON.parse(init.body).model;
      calls.push(model);
      if (model === 'quota-model') return new Response(JSON.stringify({error:{message:'Free quota exceeded. Please retry in 1h.',code:429}}), {status:429,headers:{'content-type':'application/json'}});
      if (++healthyCalls > 1) return new Response(JSON.stringify({error:{message:'Temporarily busy',code:503}}), {status:503,headers:{'content-type':'application/json'}});
      return new Response(JSON.stringify({id:'fixture',choices:[{index:0,message:{role:'assistant',content:'{"value":"ok"}'},finish_reason:'stop'}]}), {headers:{'content-type':'application/json'}});
    };
    const request = {schema:z.object({value:z.string()}),system:'Fixture',user:'Fixture',maxTokens:30};
    const first = await generateJSON(request);
    const errors = [];
    for (let n=0;n<2;n++) { try { await generateJSON(request); } catch(e) { errors.push(e.kind); } }
    console.log(JSON.stringify({calls,first,errors}));
  `);
  try {
    const run = spawnSync(process.execPath, ['--import',resolve('node_modules/tsx/dist/loader.mjs'),main], {encoding:'utf8',timeout:15000,env:{...process.env,LLM_PROVIDER:'gemini',LLM_MODEL:'quota-model,healthy-model',GEMINI_API_KEY:'test-placeholder'}});
    assert.equal(run.status,0,run.stderr);
    const result = JSON.parse(run.stdout);
    assert.deepEqual(result.first,{value:'ok'});
    assert.deepEqual(result.calls,['quota-model','healthy-model','healthy-model']);
    assert.equal(result.errors.length,2);
    assert.equal(result.errors[1],'rate');
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

for (const outcome of ['success','busy'] as const) {
  test(`a concurrent older ${outcome} response preserves a newer quota block until reset`, () => {
    const dir = mkdtempSync(join(tmpdir(), 'a24-concurrent-fallback-'));
    const main = join(dir, 'main.mts');
    writeFileSync(main, `
      import { generateJSON } from ${JSON.stringify(pathToFileURL(resolve('lib/llm.ts')).href)};
      import * as z from ${JSON.stringify(pathToFileURL(resolve('node_modules/zod/v4/index.js')).href)};
      let release, started;
      const firstStarted = new Promise(r => started=r);
      const firstResponse = new Promise(r => release=r);
      const initialTime = Date.now();
      let clock = initialTime;
      Date.now = () => clock;
      let calls = 0;
      const ok = () => new Response(JSON.stringify({id:'fixture',choices:[{index:0,message:{role:'assistant',content:'{"value":"ok"}'},finish_reason:'stop'}]}), {headers:{'content-type':'application/json'}});
      globalThis.fetch = async () => {
        calls++;
        if (calls===1) { started(); return firstResponse; }
        if (calls===2) return new Response(JSON.stringify({error:{message:'Free quota exceeded. Please retry in 1h.',code:429}}), {status:429,headers:{'content-type':'application/json'}});
        return ok();
      };
      const request = {schema:z.object({value:z.string()}),system:'Fixture',user:'Fixture',maxTokens:30};
      const older = generateJSON(request).catch(e=>e.kind);
      await firstStarted;
      const blocked = await generateJSON(request).catch(e=>e.kind);
      release(${JSON.stringify(outcome)}==='success' ? ok() : new Response(JSON.stringify({error:{message:'Busy',code:503}}), {status:503,headers:{'content-type':'application/json'}}));
      await older;
      clock = initialTime + 11*60*1000;
      const duringBlock = await generateJSON(request).catch(e=>e.kind);
      const callsDuringBlock = calls;
      clock = initialTime + 61*60*1000;
      const afterReset = await generateJSON(request);
      console.log(JSON.stringify({blocked,duringBlock,callsDuringBlock,afterReset,calls}));
    `);
    try {
      const run = spawnSync(process.execPath,['--import',resolve('node_modules/tsx/dist/loader.mjs'),main],{encoding:'utf8',timeout:15000,env:{...process.env,LLM_PROVIDER:'gemini',LLM_MODEL:'fixture-model',GEMINI_API_KEY:'test-placeholder'}});
      assert.equal(run.status,0,run.stderr);
      const result = JSON.parse(run.stdout);
      assert.equal(result.blocked,'rate');
      assert.equal(result.callsDuringBlock,2);
      assert.equal(result.duringBlock,'rate');
      assert.deepEqual(result.afterReset,{value:'ok'});
      assert.equal(result.calls,3);
    } finally { rmSync(dir,{recursive:true,force:true}); }
  });
}

// Runs one generateJSON call per fetch script under two server keys and
// reports which key each request used and how the call ended.
function runKeys(responder: string, env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'a24-keys-'));
  const main = join(dir, 'main.mts');
  writeFileSync(main, `
    import { generateJSON, withUserKey, acceptsUserKey } from ${JSON.stringify(pathToFileURL(resolve('lib/llm.ts')).href)};
    import * as z from ${JSON.stringify(pathToFileURL(resolve('node_modules/zod/v4/index.js')).href)};
    const keys = [];
    const models = [];
    const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
    const ok = () => json({id:'fixture',choices:[{index:0,message:{role:'assistant',content:'{"value":"ok"}'},finish_reason:'stop'}]});
    const respond = (key, model) => { ${responder} };
    globalThis.fetch = async (_url, init) => {
      const key = new Headers(init.headers).get('authorization').replace('Bearer ', '');
      const model = JSON.parse(init.body).model;
      keys.push(key);
      models.push(model);
      return respond(key, model);
    };
    const request = {schema:z.object({value:z.string()}),system:'Fixture',user:'Fixture',maxTokens:30};
    const outcome = await withUserKey(process.env.TEST_USER_KEY, () => generateJSON(request)).then(() => 'ok', e => e.kind);
    console.log(JSON.stringify({keys, models, outcome, accepts: acceptsUserKey()}));
  `);
  try {
    const run = spawnSync(process.execPath, ['--import', resolve('node_modules/tsx/dist/loader.mjs'), main], {encoding:'utf8', timeout:15000,
      env: {...process.env, LLM_PROVIDER:'gemini', LLM_MODEL:'fixture-model', GEMINI_API_KEY:'server-key-one-placeholder', GEMINI_API_KEY_2:'server-key-two-placeholder', ...env}});
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout) as {keys: string[]; models: string[]; outcome: string; accepts: boolean};
  } finally { rmSync(dir, {recursive:true, force:true}); }
}

test('the next server key is used when the first is out of quota', () => {
  const r = runKeys(`return key === 'server-key-one-placeholder'
    ? json({error:{message:'Free quota exceeded. Please retry in 1h.',code:429}}, 429) : ok();`);
  assert.deepEqual(r.keys, ['server-key-one-placeholder', 'server-key-two-placeholder']);
  assert.equal(r.outcome, 'ok');
});

test('the same model on the next key is preferred over a weaker model on the first key', () => {
  const r = runKeys(`return key === 'server-key-one-placeholder' && model === 'model-a'
    ? json({error:{message:'Free quota exceeded. Please retry in 1h.',code:429}}, 429) : ok();`, {LLM_MODEL: 'model-a,model-b'});
  // Key 1's model-a runs out; key 2's model-a ranks above key 1's model-b.
  assert.equal(r.outcome, 'ok');
  assert.deepEqual(r.keys, ['server-key-one-placeholder', 'server-key-two-placeholder']);
  assert.deepEqual(r.models, ['model-a', 'model-a']);
});

test('a busy model does not move the run to the next server key', () => {
  const r = runKeys(`return json({error:{message:'Busy',code:503}}, 503);`);
  assert.deepEqual(r.keys, ['server-key-one-placeholder']);
  assert.equal(r.outcome, 'busy');
});

for (const [name, responder] of [
  ['an expired key', `return json({error:{message:'API key expired. Please renew the API key.',code:400}}, 400);`],
  ['a permission-denied key', `return json({error:{message:'Permission denied',code:403}}, 403);`],
] as const) {
  test(`${name} maps to auth`, () => {
    assert.equal(runKeys(responder, {TEST_USER_KEY: 'visitor-key-placeholder-123'}).outcome, 'auth');
  });
}

test('visitor keys are only used on gemini', () => {
  const gemini = runKeys(`return ok();`, {TEST_USER_KEY: 'visitor-key-placeholder-123'});
  assert.equal(gemini.accepts, true);
  assert.deepEqual(gemini.keys, ['visitor-key-placeholder-123']);
  const groq = runKeys(`return ok();`, {TEST_USER_KEY: 'visitor-key-placeholder-123', LLM_PROVIDER: 'groq', GROQ_API_KEY: 'groq-server-placeholder'});
  assert.equal(groq.accepts, false);
  assert.deepEqual(groq.keys, ['groq-server-placeholder']);
});
