import test from "node:test";
import assert from "node:assert/strict";
import {atlasWatchKey,readAtlasWatch,mutateAtlasWatch,makeAtlasBookmark,ATLAS_BOOKMARK_LIMIT} from "../src/domain/veto-atlas-watch.ts";
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222",now=1796688000000;
function store(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};}
const story=(i=1)=>({id:"s"+i,url:"https://example.invalid/"+i+"#section",observedAt:now-1000,clock:"PUBLISHER_PUBLISHED",title:"Publication "+i,source:"Fixture"});
const save=(s,owner,i=1)=>mutateAtlasWatch(s,owner,{kind:"save",bookmark:makeAtlasBookmark(story(i),now)},now);
test("exact owner scope and separate topic preferences",()=>{
 const s=store();
 assert.equal(mutateAtlasWatch(s,A,{kind:"topic",topic:"FX",enabled:true},now).ok,true);
 assert.equal(save(s,A).ok,true);
 assert.deepEqual(readAtlasWatch(s,B,now).value,{topics:[],bookmarks:[]});
 assert.deepEqual(readAtlasWatch(s,A,now).value.topics,["FX"]);
 assert.equal(save(s,B,2).ok,true);
 assert.equal(mutateAtlasWatch(s,A,{kind:"topic",topic:"FX",enabled:false},now).ok,true);
 assert.equal(mutateAtlasWatch(s,A,{kind:"remove",url:"https://example.invalid/1"},now).ok,true);
 assert.equal(readAtlasWatch(s,B,now).value.bookmarks[0].id,"s2");
 assert.deepEqual(readAtlasWatch(s,A,now).value,{topics:[],bookmarks:[]});
 assert.equal(readAtlasWatch(s,"guest",now).ok,false);
});
test("canonical URL dedup, no silent eviction, historical bookmarks remain labelled records",()=>{
 const s=store();
 for(let i=0;i<ATLAS_BOOKMARK_LIMIT;i++)assert.equal(save(s,A,i).ok,true);
 assert.equal(save(s,A,0).ok,true);
 assert.deepEqual(save(s,A,99),{ok:false,reason:"LIMIT"});
 const result=readAtlasWatch(s,A,now+31*86400000);
 assert.equal(result.ok,true);
 assert.equal(result.value.bookmarks.length,ATLAS_BOOKMARK_LIMIT);
 assert.equal(result.value.bookmarks.at(-1).url,"https://example.invalid/0");
 assert.equal(result.value.bookmarks.at(-1).savedAt,now);
});
test("reject unsafe links, invalid clocks and out-of-window capture",()=>{
 for(const patch of [{url:"http://example.invalid/a"},{url:"https://u:p@example.invalid/a"},{clock:"UNSPECIFIED"},{observedAt:now-7*86400000-1},{observedAt:now+60001},{title:" "},{source:""}]){
  assert.equal(makeAtlasBookmark({...story(),...patch},now),null);
 }
 const s=store();
 assert.equal(mutateAtlasWatch(s,A,{kind:"topic",topic:"unknown",enabled:true},now).ok,false);
 assert.equal(mutateAtlasWatch(s,A,{kind:"save",bookmark:{...makeAtlasBookmark(story(),now),savedAt:now-1}},now).ok,false);
});
test("malformed archive is not overwritten; storage errors and readback mismatch fail closed",()=>{
 const s=store(),key=atlasWatchKey(A);
 for(const raw of ["{",JSON.stringify({topics:["FX","FX"],bookmarks:[]}),JSON.stringify({topics:[],bookmarks:[{...makeAtlasBookmark(story(),now),secret:"x"}]}),"x".repeat(120001)]){
  s.setItem(key,raw);
  assert.equal(readAtlasWatch(s,A,now).ok,false);
  assert.equal(save(s,A).ok,false);
  assert.equal(s.getItem(key),raw);
 }
 const blocked={getItem:()=>{throw Error("denied")},setItem:()=>{throw Error("denied")}};
 assert.equal(save(blocked,A).ok,false);
 assert.deepEqual(save({getItem:()=>null,setItem:()=>{}},A),{ok:false,reason:"CONFLICT"});
});

test("serialized storage limit cannot produce an unreadable archive",()=>{
 const s=store(),key=atlasWatchKey(A);
 let blocked=false;
 for(let i=0;i<20;i++){
  const before=s.getItem(key);
  const bookmark=makeAtlasBookmark({...story(i),url:"https://example.invalid/"+i+"/"+"x".repeat(3900),id:"\u0001".repeat(512),title:"\u0001".repeat(300),source:"\u0001".repeat(120)},now);
  assert.ok(bookmark);
  const result=mutateAtlasWatch(s,A,{kind:"save",bookmark},now);
  if(!result.ok){assert.equal(result.reason,"LIMIT");assert.equal(s.getItem(key),before);blocked=true;break;}
  assert.equal(readAtlasWatch(s,A,now).ok,true);
 }
 assert.equal(blocked,true);
});
