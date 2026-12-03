import test from 'node:test';import assert from 'node:assert/strict';import {checkLyrics} from '../../lib/lyrics';
const candidate=(id:string,title:string,artist='Fixture Artist')=>({id,title,artist,album:'Fixture',source:'search',duration:1} as any);
test('wrong title or first-token-only artist cannot count as found or instrumental',async()=>{
 let events:any[]=[];let calls=0;globalThis.fetch=(async()=>{calls++;return new Response(JSON.stringify([{trackName:'Wrong song',artistName:'Fixture Artist',plainLyrics:'unrelated text',instrumental:false},{trackName:'Expected',artistName:'Fixture Other',plainLyrics:null,instrumental:true}]),{status:200});}) as any;
 const r=await checkLyrics(candidate('fixture-1','Expected'),x=>events.push(x));assert.equal(r.found,false);assert.equal(events[0].outcome,'missing');assert.equal(events[0].networkRequests,1);assert.equal(calls,1);
});
test('found/cache/instrumental/error metadata, no lyric text in telemetry',async()=>{
 const text='fixture line one\nfixture line one\nfixture line two';let calls=0;let events:any[]=[];
 globalThis.fetch=(async()=>{calls++;return new Response(JSON.stringify([{trackName:'Matched',artistName:'Fixture Artist',plainLyrics:text,instrumental:false}]),{status:200});}) as any;
 const a=await checkLyrics(candidate('fixture-2','Matched'),x=>events.push(x));const b=await checkLyrics(candidate('fixture-2','Matched'),x=>events.push(x));assert(a.found);assert(b.found);assert.equal(calls,1);assert.equal(events[0].outcome,'found');assert.equal(events[1].cacheHit,true);assert.equal(events[1].networkRequests,0);assert(events[0].excerptChars>0);assert(!JSON.stringify(events).includes('fixture line'));
 globalThis.fetch=(async()=>new Response(JSON.stringify([{trackName:'Instrument',artistName:'Fixture Artist',plainLyrics:null,instrumental:true}]),{status:200})) as any;
 await checkLyrics(candidate('fixture-3','Instrument'),x=>events.push(x));assert.equal(events.at(-1).outcome,'instrumental');
 globalThis.fetch=(async()=>new Response('{}',{status:503})) as any;
 await checkLyrics(candidate('fixture-4','Error'),x=>events.push(x));assert.equal(events.at(-1).outcome,'error');
 await checkLyrics(undefined,x=>events.push(x));assert.equal(events.at(-1).outcome,'unknown-id');assert.equal(events.at(-1).networkRequests,0);
});

test('disabled arm cannot call the lyric provider even if the model hallucinates the tool',async()=>{let requests=0;globalThis.fetch=(async()=>{requests++;throw Error('must not fetch')}) as any;let events:any[]=[];const r=await checkLyrics(candidate('fixture-disabled','Disabled'),e=>events.push(e),false);assert('error' in r);assert.equal(requests,0);assert.equal(events[0].outcome,'disabled');});
