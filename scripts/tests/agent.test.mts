import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

test('the agent retries a 9-track response before reporting a completed playlist', () => {
  const dir = mkdtempSync(join(tmpdir(), 'a24-agent-'));
  const fixture = join(dir, 'llm.mjs');
  writeFileSync(fixture, `
    let calls = 0;
    export async function streamWithTools(_messages, _tools, opts) {
      calls++;
      const lines = [JSON.stringify({profile: {archetype: 'Fixture', tagline: 'Fixture', portrait: 'Fixture', axes: {acoustic_to_electronic: 50, warm_to_cold: 50, still_to_restless: 50, intimate_to_epic: 50}}})];
      for (let n = 1; n <= (calls === 1 ? 9 : 10); n++) lines.push(JSON.stringify({id: 'dz:' + n, signal: 'theme', why: 'Fixture'}));
      const content = lines.join('\\n');
      opts.onText(content);
      return {role: 'assistant', content};
    }
  `);
  const preload = join(dir, 'preload.mjs');
  writeFileSync(preload, `
    import { registerHooks } from 'node:module';
    import { pathToFileURL } from 'node:url';
    registerHooks({ resolve(specifier, context, next) {
      const resolved = next(specifier, context);
      if (resolved.url.endsWith('/lib/llm.ts')) return {url: pathToFileURL(${JSON.stringify(fixture)}).href, shortCircuit: true};
      return resolved;
    }});
    globalThis.fetch = async url => new Response(JSON.stringify({data: String(url).includes('/search/album')
      ? [{id: 100, title: 'Moonlight Original Motion Picture Soundtrack', nb_tracks: 15, cover_medium: '', artist: {name: 'Fixture'}}]
      : Array.from({length: 15}, (_, i) => ({id: i + 1, title: 'Track ' + (i + 1), preview: '', link: '', artist: {name: 'Artist ' + (i + 1)}}))
    }), {headers: {'content-type': 'application/json'}});
  `);
  const main = join(dir, 'main.mts');
  writeFileSync(main, `
    import { runAgent } from ${JSON.stringify(pathToFileURL(resolve('lib/agent.ts')).href)};
    const events = [];
    await runAgent({films: [{id:'moonlight', title:'Moonlight', year:2016}], moment:'', onRepeat:''}, e => events.push(e));
    const done = events.find(e => e.type === 'done');
    const finalProfile = events.findLastIndex(e => e.type === 'profile');
    console.log(JSON.stringify({rounds: done?.rounds, finalPicks: events.slice(finalProfile).filter(e => e.type === 'track').length}));
  `);
  try {
    const child = spawnSync(process.execPath, ['--import', preload, '--import', resolve('node_modules/tsx/dist/loader.mjs'), main], {encoding:'utf8', timeout:15000});
    assert.equal(child.status, 0, child.stderr);
    const result = JSON.parse(child.stdout);
    assert.equal(result.rounds, 2);
    assert.equal(result.finalPicks, 10);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});

// Runs the agent once against a scripted model; `script` is the body of a
// function (calls) => array of pick objects for that turn.
function runScripted(script: string, env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'a24-agent-'));
  const fixture = join(dir, 'llm.mjs');
  writeFileSync(fixture, `
    let calls = 0;
    const picksFor = (calls) => { ${script} };
    export async function streamWithTools(_messages, _tools, opts) {
      calls++;
      const lines = [JSON.stringify({profile: {archetype: 'Fixture', tagline: 'Fixture', portrait: 'Fixture', axes: {acoustic_to_electronic: 50, warm_to_cold: 50, still_to_restless: 50, intimate_to_epic: 50}}})];
      for (const p of picksFor(calls)) lines.push(JSON.stringify(p));
      const content = lines.join('\\n');
      opts.onText(content);
      return {role: 'assistant', content};
    }
  `);
  const preload = join(dir, 'preload.mjs');
  writeFileSync(preload, `
    import { registerHooks } from 'node:module';
    import { pathToFileURL } from 'node:url';
    registerHooks({ resolve(specifier, context, next) {
      const resolved = next(specifier, context);
      if (resolved.url.endsWith('/lib/llm.ts')) return {url: pathToFileURL(${JSON.stringify(fixture)}).href, shortCircuit: true};
      return resolved;
    }});
    globalThis.fetch = async url => new Response(JSON.stringify({data: String(url).includes('/search/album')
      ? [{id: 100, title: 'Moonlight Original Motion Picture Soundtrack', nb_tracks: 15, cover_medium: '', artist: {name: 'Fixture'}}]
      : Array.from({length: 15}, (_, i) => ({id: i + 1, title: 'Track ' + (i + 1), preview: '', link: '', artist: {name: 'Artist ' + (i + 1)}}))
    }), {headers: {'content-type': 'application/json'}});
  `);
  const main = join(dir, 'main.mts');
  writeFileSync(main, `
    import { runAgent } from ${JSON.stringify(pathToFileURL(resolve('lib/agent.ts')).href)};
    const events = [];
    await runAgent({films: [{id:'moonlight', title:'Moonlight', year:2016}], moment:'', onRepeat:''}, e => events.push(e));
    const done = events.find(e => e.type === 'done');
    const finalProfile = events.findLastIndex(e => e.type === 'profile');
    const tracks = events.slice(finalProfile).filter(e => e.type === 'track').map(e => e.track);
    console.log(JSON.stringify({rounds: done?.rounds, tracks}));
  `);
  try {
    const child = spawnSync(process.execPath, ['--import', preload, '--import', resolve('node_modules/tsx/dist/loader.mjs'), main], {encoding:'utf8', timeout:15000, env: {...process.env, EXP_PLAN_EXECUTE: '0', ...env}}); // these scripts model the free multi-round loop
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout) as {rounds: number; tracks: {why: string; signal: string}[]};
  } finally { rmSync(dir, {recursive:true, force:true}); }
}

test('with both questions skipped, no pick keeps the "From your answers" signal', () => {
  const result = runScripted(`return Array.from({length: 15}, (_, i) => ({id: 'dz:' + (i + 1), signal: 'you', why: 'Fixture reason here.'}));`);
  assert.equal(result.rounds, 1);
  assert.equal(result.tracks.length, 10);
  assert.ok(result.tracks.every(t => t.signal === 'bridge'));
});

test('a reason naming an unpicked title goes back for repair, or is stripped on the last turn', () => {
  const script = `return Array.from({length: 10}, (_, i) => ({id: 'dz:' + (i + 1), signal: 'theme',
    why: calls === 1 && i === 3 ? 'Soft and slow, like the porch in Pearl.' : i === 5 ? 'The song you have on repeat, slowed down and stretched out.' : 'Fixture reason here.'}));`;
  // One repair round; the reason that is still bad after it is stripped.
  const repaired = runScripted(script);
  assert.equal(repaired.rounds, 2);
  assert.equal(repaired.tracks[3].why, 'Fixture reason here.');
  assert.equal(repaired.tracks[5].why, 'Slowed down and stretched out.');
  // A single-turn run has no repair round: strip right away.
  const stripped = runScripted(script, {EXP_MAX_ROUNDS: '1'});
  assert.equal(stripped.rounds, 1);
  assert.equal(stripped.tracks.length, 10);
  assert.equal(stripped.tracks[3].why, 'Soft and slow.');
  assert.equal(stripped.tracks[5].why, 'Slowed down and stretched out.');
});
