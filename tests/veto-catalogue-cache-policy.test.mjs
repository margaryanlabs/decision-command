import test from "node:test";
import assert from "node:assert/strict";
import {catalogueTtlMs,catalogueSnapshotFresh} from "../src/domain/veto-catalogue-cache-policy.ts";
const now=Date.parse("2026-11-24T14:40:00Z");
test("Binance metadata cache lasts five minutes, not quote or trade authority",()=>{
  assert.equal(catalogueTtlMs("binance"),300000);
  assert.equal(catalogueSnapshotFresh("binance",now-299999,now),true);
  assert.equal(catalogueSnapshotFresh("binance",now-300000,now),false);
});
test("other venue lifetimes remain unchanged",()=>{
  for(const venue of ["bybit","okx"]){
    assert.equal(catalogueTtlMs(venue),60000);
    assert.equal(catalogueSnapshotFresh(venue,now-59999,now),true);
    assert.equal(catalogueSnapshotFresh(venue,now-60000,now),false);
  }
});
test("invalid and future timestamps fail closed",()=>{
  for(const time of [0,NaN,Infinity,now+1,now-.5])assert.equal(catalogueSnapshotFresh("binance",time,now),false);
});
