// P17 retrieval r2: exact normalized title + artist. Telemetry never contains lyrics.
import type { Candidate } from './tools';
const EXCERPT_CHARS=400;
type Outcome='found'|'instrumental'|'missing'|'error';
export type LyricsTelemetry={trackId:string|null;outcome:Outcome|'unknown-id'|'disabled';cacheHit:boolean;networkRequests:number;fetchMilliseconds:number;totalMilliseconds:number;excerptChars:number};
type Entry={text:string|null;outcome:Outcome};
const cache=new Map<string,Entry>();
type LrcResult={trackName:string;artistName:string;plainLyrics:string|null;instrumental:boolean};
function simplify(s:string){return s.toLowerCase().replace(/\(.*?\)|\[.*?\]/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
async function lyricsFor(c:Candidate):Promise<Entry&{cacheHit:boolean;networkRequests:number;fetchMilliseconds:number}>{
 const key=`${simplify(c.title)}|${simplify(c.artist)}`;
 if(cache.has(key))return {...cache.get(key)!,cacheHit:true,networkRequests:0,fetchMilliseconds:0};
 const params=new URLSearchParams({track_name:c.title.replace(/\(.*?\)/g,'').trim(),artist_name:c.artist});
 const start=Date.now();let entry:Entry={text:null,outcome:'missing'};
 try{
  const res=await fetch(`https://lrclib.net/api/search?${params}`,{headers:{'User-Agent':'Afterimage/0.1 (student project)'},signal:AbortSignal.timeout(10000)});
  if(!res.ok)entry={text:null,outcome:'error'};
  else{
   const hits=await res.json() as LrcResult[];
   const exact=hits.filter(h=>typeof h.trackName==='string'&&typeof h.artistName==='string'&&simplify(h.trackName)===simplify(c.title)&&simplify(h.artistName)===simplify(c.artist));
   const text=exact.find(h=>typeof h.plainLyrics==='string'&&h.plainLyrics.trim())?.plainLyrics;
   entry=text?{text,outcome:'found'}:exact.some(h=>h.instrumental)?{text:'',outcome:'instrumental'}:{text:null,outcome:'missing'};
  }
 }catch{entry={text:null,outcome:'error'};}
 cache.set(key,entry);return {...entry,cacheHit:false,networkRequests:1,fetchMilliseconds:Date.now()-start};
}
function excerpt(lyrics:string){const seen=new Set<string>();return lyrics.split('\n').map(l=>l.trim()).filter(l=>l&&!seen.has(l.toLowerCase())&&seen.add(l.toLowerCase())).join(' / ').slice(0,EXCERPT_CHARS);}
export async function checkLyrics(candidate:Candidate|undefined,observe?:(event:LyricsTelemetry)=>void,enabled=true){
 const started=Date.now();
 if(!enabled){observe?.({trackId:candidate?.id??null,outcome:'disabled',cacheHit:false,networkRequests:0,fetchMilliseconds:0,totalMilliseconds:0,excerptChars:0});return {error:'Lyrics tool is not enabled for this experiment arm.'};}
 if(!candidate){observe?.({trackId:null,outcome:'unknown-id',cacheHit:false,networkRequests:0,fetchMilliseconds:0,totalMilliseconds:Date.now()-started,excerptChars:0});return {error:'Unknown track id: only ids returned by other tools can be checked.'};}
 const lookup=await lyricsFor(candidate);const text=lookup.text?excerpt(lookup.text):'';
 observe?.({trackId:candidate.id,outcome:lookup.outcome,cacheHit:lookup.cacheHit,networkRequests:lookup.networkRequests,fetchMilliseconds:lookup.fetchMilliseconds,totalMilliseconds:Date.now()-started,excerptChars:text.length});
 if(lookup.text===null)return {title:candidate.title,artist:candidate.artist,found:false};
 if(lookup.text==='')return {title:candidate.title,artist:candidate.artist,found:true,instrumental:true};
 return {title:candidate.title,artist:candidate.artist,found:true,excerpt:text};
}
