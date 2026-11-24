import test from "node:test";
import assert from "node:assert/strict";
import {canReuseBinanceCatalogue,BINANCE_METADATA_MAX_STALE_MS} from "../src/domain/veto-binance-catalogue-recovery.ts";
const now=Date.parse("2026-11-24T14:45:00Z");
test("only a bounded previous Binance snapshot is reusable during a cooldown",()=>{
  assert.equal(canReuseBinanceCatalogue("binance",now-300001,now,2914),true);
  assert.equal(canReuseBinanceCatalogue("binance",now-BINANCE_METADATA_MAX_STALE_MS,now,2914),true);
  assert.equal(canReuseBinanceCatalogue("binance",now-BINANCE_METADATA_MAX_STALE_MS-1,now,2914),false);
});
test("never mix venues or invent a valid snapshot",()=>{
  for(const venue of ["bybit","okx","kraken"])assert.equal(canReuseBinanceCatalogue(venue,now-1000,now,2914),false);
  for(const at of [0,NaN,Infinity,now+1,now-.5])assert.equal(canReuseBinanceCatalogue("binance",at,now,2914),false);
});
test("no stale fallback without a real bounded retry window",()=>{
  for(const delay of [0,-1,NaN,Infinity,1.5,1000000])assert.equal(canReuseBinanceCatalogue("binance",now-1000,now,delay),false);
});
