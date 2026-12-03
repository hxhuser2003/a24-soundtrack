import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {spawnSync} from 'node:child_process';
function capture(agent:string,mode:string,enabled?:string,plan=false,short=false){
 const dir=mkdtempSync(join(tmpdir(),'p17b-guidance-'));
 try{
  const fixture=join(dir,'llm.mjs'),preload=join(dir,'preload.mjs'),main=join(dir,'main.mts');
  writeFileSync(fixture,`
    let calls=0;const choices=[];
    export async function streamWithTools(messages,tools,opts){
      calls++;choices.push(opts.toolChoice);globalThis.captured={system:messages[0].content,tools,choices};
      if(process.env.EXP_PLAN_EXECUTE!=='0'&&(calls===1||(process.env.FIXTURE_SHORT==='1'&&calls===4)))return {role:'assistant',content:null,tool_calls:[{id:'search',type:'function',function:{name:'search_tracks',arguments:JSON.stringify({query:'Fixture'})}}]};
      if(process.env.EXP_PLAN_EXECUTE!=='0'&&calls===2&&opts.toolChoice!=='none')return {role:'assistant',content:null,tool_calls:[{id:'lyrics',type:'function',function:{name:'check_lyrics',arguments:JSON.stringify({id:'dz:1'})}}]};
      const profile={profile:{archetype:'Fixture',tagline:'Fixture',portrait:'Fixture',axes:{acoustic_to_electronic:50,warm_to_cold:50,still_to_restless:50,intimate_to_epic:50}}};
      const content=[JSON.stringify(profile),...Array.from({length:process.env.FIXTURE_SHORT==='1'&&calls===3?9:10},(_,i)=>JSON.stringify({id:'dz:'+(i+1),signal:'visual',why:'Fixture reason.'}))].join(String.fromCharCode(10));
      opts.onText(content);return {role:'assistant',content};
    }
  `);
  writeFileSync(preload,`import {registerHooks} from 'node:module';import {pathToFileURL} from 'node:url';registerHooks({resolve(s,c,next){const r=next(s,c);return r.url.endsWith('/lib/llm.ts')?{url:pathToFileURL(${JSON.stringify(fixture)}).href,shortCircuit:true}:r;}});globalThis.fetch=async url=>new Response(JSON.stringify({data:String(url).includes('/search/album')?[{id:100,title:'Moonlight Original Motion Picture Soundtrack',nb_tracks:15,artist:{name:'Fixture'}}]:Array.from({length:15},(_,i)=>({id:i+1,title:'Track '+(i+1),artist:{name:'Artist '+(i+1)}}))}),{headers:{'content-type':'application/json'}});`);
  writeFileSync(main,`import {cacheKey} from ${JSON.stringify(resolve('lib/result-cache.ts'))};import {runAgent} from ${JSON.stringify(agent)};let tracks=0;await runAgent({films:[{id:'moonlight',title:'Moonlight',year:2016}],moment:'',onRepeat:''},e=>{if(e.type==='profile')tracks=0;if(e.type==='track')tracks++;});console.log(JSON.stringify({...globalThis.captured,tracks,cache:cacheKey({filmIds:['moonlight'],moment:'',onRepeat:''})}));`);
  const child=spawnSync(process.execPath,['--import',preload,'--import',resolve('node_modules/tsx/dist/loader.mjs'),main],{encoding:'utf8',timeout:15000,env:{NODE_ENV:'test',PATH:process.env.PATH,...(enabled===undefined?{}:{EXP_LYRICS:enabled}),...(mode?{EXP_LYRICS_GUIDANCE:mode}:{}),EXP_MAX_ROUNDS:'1',...(plan?{}:{EXP_PLAN_EXECUTE:'0'}),...(short?{FIXTURE_SHORT:'1'}:{})}});
  assert.equal(child.status,0,child.stderr);return JSON.parse(child.stdout);
 }finally{rmSync(dir,{recursive:true,force:true});}
}
test('product defaults to guided lyric workflow; explicit opt-out removes tool and instructions',()=>{
 const active=capture(resolve('lib/agent.ts'),'');
 assert.equal(active.tracks,10);assert.match(active.system,/even if you think you know/);
 assert(active.tools.some((t:any)=>t.function.name==='check_lyrics'));
 const off=capture(resolve('lib/agent.ts'),'','0');assert.equal(off.tracks,10);
 assert(!off.tools.some((t:any)=>t.function.name==='check_lyrics'));
 assert(!off.system.includes('complete this lyrics workflow'));
});

test('guided and disabled policy cannot replay the same cached result',()=>{assert.notEqual(capture(resolve('lib/agent.ts'),'').cache,capture(resolve('lib/agent.ts'),'','0').cache);});

test('plan-execute is the default and leaves a tool turn for guided lyric checks before write-only',()=>{const r=capture(resolve('lib/agent.ts'),'guided',undefined,true);assert.equal(r.tracks,10);assert.deepEqual(r.choices,['auto','auto','none']);});

test('explicit lyric opt-out takes precedence over a saved guided setting',()=>{const off=capture(resolve('lib/agent.ts'),'guided','0');assert.equal(off.tracks,10);assert(!off.tools.some((t:any)=>t.function.name==='check_lyrics'));});

test('with guided lyrics, a short plan-execute playlist still gets one repair search turn',()=>{const r=capture(resolve('lib/agent.ts'),'guided',undefined,true,true);assert.equal(r.tracks,10);assert.deepEqual(r.choices,['auto','auto','none','auto','none']);});
