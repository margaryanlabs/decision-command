import test from "node:test";
import assert from "node:assert/strict";
import {atlasStream} from "../src/domain/veto-atlas-stream.ts";
const now=1796688000000;
const story=(id,at=now-1000,extra={})=>({id,title:id,source:"Fixture",url:"https://example.invalid/"+id,observedAt:at,clock:"PUBLISHER_PUBLISHED",...extra});
const lane=(id,publishedEvidence,evidenceState="CURRENT")=>({id,publishedEvidence,evidenceState});
const desk=(lanes,extra={})=>({lanes,sourceIsFresh:true,sourceObservedAt:now-1000,...extra});
test("deduplicate canonical publication URLs and retain all matching topics",()=>{
 const a=story("a",now-2000,{clock:"INDEX_FIRST_SEEN",url:"https://example.invalid/a#one"});
 const b=story("b",now-3000,{url:"https://example.invalid/a#two"});
 const d=desk([lane("MACRO",[a]),lane("RATES",[b]),lane("FX",[story("c")])]);
 const all=atlasStream(d,now);
 assert.deepEqual(all.map(x=>x.id),["c","b"]);
 assert.deepEqual(all[1].lenses,["MACRO","RATES"]);
 assert.equal(all[1].url,"https://example.invalid/a");
 assert.equal(atlasStream(d,now,"MACRO")[0].id,"b");
 assert.equal(atlasStream(d,now,"FX")[0].id,"c");
 assert.deepEqual(atlasStream(d,now,"EQUITIES"),[]);
});
test("reject stale, absent or invalid snapshot clocks",()=>{
 const d=desk([lane("MACRO",[story("a")])]);
 for(const extra of [{sourceIsFresh:false},{sourceObservedAt:null},{sourceObservedAt:now-900001},{sourceObservedAt:now+60001},{sourceObservedAt:0}]){
  assert.deepEqual(atlasStream({...d,...extra},now),[]);
 }
 assert.deepEqual(atlasStream(d,NaN),[]);
});
test("exclude unsupported clocks, unsafe source URLs and stale lanes",()=>{
 const invalid=[story("unknown",now,{clock:"UNSPECIFIED"}),story("future",now+60001),story("old",now-7*86400000-1),story("bad",now,{url:"http://example.invalid/x"}),story("auth",now,{url:"https://u:p@example.invalid/x"}),story("malformed",now,{url:"not-a-url"})];
 const d=desk([lane("MACRO",[...invalid,story("ok")]),lane("FX",[story("stale")],"STALE")]);
 assert.deepEqual(atlasStream(d,now).map(x=>x.id),["ok"]);
});
test("bounded chronological stream does not mutate source list",()=>{
 const items=Array.from({length:25},(_,i)=>story(String(i),now-1000+i));
 const all=atlasStream(desk([lane("MACRO",items)]),now);
 assert.equal(all.length,20);
 assert.equal(all[0].id,"24");
 assert.equal(items[0].id,"0");
});
