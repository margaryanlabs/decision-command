import test from "node:test";
import assert from "node:assert/strict";
import {projectCouncilGeopolitics} from "../src/domain/veto-council-geopolitics.ts";
const now=Date.parse("2026-11-24T12:00:00Z");
const article=(title,url,at=now-60000,clock="PUBLISHER_PUBLISHED")=>({id:url,title,url,source:"fixture",publishedAt:at,timestampBasis:clock,topic:"GENERAL",assets:[],language:"English"});
const ctx=(news,asOf=now)=>({asOf,news,social:[],sentiment:null,sources:{news:"READY",social:"EMPTY",sentiment:"EMPTY",x:"NOT_CONNECTED"}});
test("keeps relevant fresh headlines, clocks and provenance",()=>{
 const result=projectCouncilGeopolitics(ctx([article("New sanctions announced on trade","https://example.com/a"),article("New tariffs under discussion","https://example.org/b",now-120000,"INDEX_FIRST_SEEN"),article("Sports results released","https://example.net/c")]),now);
 assert.equal(result.status,"OBSERVED");assert.deepEqual(result.headlines.map(x=>x.id),["GEO_1","GEO_2"]);assert.equal(result.headlines[1].clock,"INDEX_FIRST_SEEN");
});
test("rejects future, stale, undated and unsafe links",()=>{
 const rows=[article("Sanctions discussed","https://example.com/a",now+1),article("Sanctions discussed","https://example.com/b",now-3*86400000),article("Sanctions discussed","https://example.com/c",now-1,"UNSPECIFIED"),article("Sanctions discussed","https://private.internal/a"),article("Sanctions discussed","http://example.com/a")];
 assert.equal(projectCouncilGeopolitics(ctx(rows),now).status,"EMPTY");assert.equal(projectCouncilGeopolitics(ctx([],now-700000),now).status,"UNAVAILABLE");
});
test("deduplicates titles and URLs and limits one host",()=>{
 const result=projectCouncilGeopolitics(ctx([article("Sanctions first","https://example.com/a"),article("Sanctions first","https://example.org/a"),article("Sanctions second","https://example.com/b"),article("Sanctions third","https://example.com/c")]),now);
 assert.equal(result.headlines.length,2);
});

test("Council headline projection requires matching receipt for new snapshots",()=>{
  const checkedAt=now-1000,receipt={id:"GDELT",status:"READY",acceptedCount:1,startedAt:checkedAt-1000,checkedAt,licensing:"REVIEW_REQUIRED"};
  const h={...article("Sanctions discussed","https://example.com/a"),sourceAdapterId:"GDELT",ingestedAt:checkedAt};
  assert.equal(projectCouncilGeopolitics({...ctx([h]),sourceReceipts:[receipt]},now).status,"OBSERVED");
  assert.equal(projectCouncilGeopolitics({...ctx([h]),sourceReceipts:[]},now).status,"EMPTY");
  assert.equal(projectCouncilGeopolitics({...ctx([{...h,ingestedAt:checkedAt-1}]),sourceReceipts:[receipt]},now).status,"EMPTY");
});
