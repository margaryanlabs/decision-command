import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeNarrativeSnapshot,createEyeNarrativeTracker} from "../src/domain/eye-narrative-tracker.ts";
const t=1800000000000;
const receipt=(id,count,at=t)=>({id,status:count===null?"UNAVAILABLE":count===0?"EMPTY":"READY",startedAt:at-100,checkedAt:at,acceptedCount:count,licensing:"REVIEW_REQUIRED"});
const article=(url,title,id="BBC_BUSINESS",at=t)=>({id:url,url,title,source:id,publishedAt:at-1000,ingestedAt:at,sourceAdapterId:id,timestampBasis:"PUBLISHER_PUBLISHED",topic:"GENERAL",assets:[],language:"English"});
test("per-adapter normalized counts are not the UI cap or global news volume",()=>{
 const items=Array.from({length:30},(_,i)=>article("https://bbc.co.uk/"+i,"Inflation update"));
 const r=buildEyeNarrativeSnapshot(items,[receipt("BBC_BUSINESS",30)],t);
 assert.equal(r.sources[0].topics.MACRO,30);assert.equal(r.sources[0].uniqueCount,30);assert.equal(r.publicOpinionMeasured,false);
 assert.ok(!JSON.stringify(r).includes("https://"));
});
test("canonical fragment duplicates collapse within adapter, not across adapters",()=>{
 const url="https://bbc.co.uk/1",items=[article(url,"Bitcoin"),article(url+"#fragment","Bitcoin"),article(url,"Bitcoin","GDELT")];
 const r=buildEyeNarrativeSnapshot(items,[receipt("BBC_BUSINESS",2),receipt("GDELT",1)],t);
 assert.deepEqual(r.sources.map(s=>s.uniqueCount),[1,1]);
});
test("unavailable, empty and inconsistent are distinct",()=>{
 const r=buildEyeNarrativeSnapshot([], [receipt("BBC_BUSINESS",null),receipt("GDELT",0),receipt("COINDESK",1)],t);
 assert.deepEqual(r.sources.map(s=>s.status),["UNAVAILABLE","INCONSISTENT","EMPTY"]);
 assert.equal(r.sources[0].topics,null);assert.equal(r.sources[2].topics.GENERAL,0);
});
test("future timestamps, unmatched receipt counts and conflicting duplicate topics fail closed",()=>{
 const url="https://bbc.co.uk/1";
 for(const items of [[{...article(url,"Bitcoin"),publishedAt:t+1}],[article(url,"Bitcoin"),article(url,"Inflation")]]){
  const r=buildEyeNarrativeSnapshot(items,[receipt("BBC_BUSINESS",items.length)],t);
  assert.equal(r.sources[0].status,"INCONSISTENT");assert.equal(r.sources[0].topics,null);
 }
 assert.equal(buildEyeNarrativeSnapshot([], [receipt("BBC_BUSINESS",0,t+1)],t),null);
});
test("social and crypto index are not headline narrative sources",()=>{
 const r=buildEyeNarrativeSnapshot([], [receipt("BLUESKY",0),receipt("ALTERNATIVE_ME",0),receipt("GDELT",0)],t);
 assert.deepEqual(r.sources.map(s=>s.id),["GDELT"]);
});
test("aggregate history is bounded and cutoff safe",()=>{
 const b=createEyeNarrativeTracker(2);
 for(let i=0;i<3;i++)assert.equal(b.record([], [receipt("GDELT",0,t+i)],t+i),true);
 assert.equal(b.read(t).length,0);assert.equal(b.read(t+1).length,1);
 const v=b.read(t+2);v[0].sources[0].topics.MACRO=100;
 assert.equal(b.read(t+2)[0].sources[0].topics.MACRO,0);
 assert.equal(b.record([], [receipt("GDELT",0,t+2)],t+2),false);
});

test("failed collection is retained as a barrier, not usable evidence",()=>{
 const b=createEyeNarrativeTracker();
 assert.equal(b.record([], [receipt("GDELT",0,t)],t),true);
 assert.equal(b.record([], [receipt("GDELT",null,t+180000)],t+180000),false);
 assert.equal(b.record([], [receipt("GDELT",0,t+360000)],t+360000),true);
 const history=b.read(t+360000);
 assert.equal(history.length,3);
 assert.equal(history[1].sources[0].status,"UNAVAILABLE");
 assert.equal(history[1].sources[0].topics,null);
 assert.equal(b.read(t).length,1);
});
test("invalid receipt attempts break chronology without inventing sources",()=>{
 const b=createEyeNarrativeTracker();
 assert.equal(b.record([], [receipt("GDELT",0,t)],t),true);
 assert.equal(b.record([], [receipt("GDELT",0,t+180001)],t+180000),false);
 assert.deepEqual(b.read(t+180000).at(-1).sources,[]);
 assert.equal(b.record([], [receipt("GDELT",0,t+180000)],t+180000),false);
 assert.equal(b.record([],[],NaN),false);
});
