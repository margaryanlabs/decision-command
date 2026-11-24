import test from "node:test";
import assert from "node:assert/strict";
import {councilSourceClock} from "../src/domain/veto-council-source-clock.ts";
const at=Date.parse("2026-11-24T14:45:00Z");
test("cache reads preserve source retrieval time",()=>{
  assert.equal(councilSourceClock(at,at+60000,900000),new Date(at).toISOString());
  assert.equal(councilSourceClock(at,at+900000,900000),new Date(at).toISOString());
});
test("expired, future and invalid source clocks fail closed",()=>{
  assert.equal(councilSourceClock(at,at+900001,900000),null);
  assert.equal(councilSourceClock(at,at-1,900000),null);
  for(const value of [0,NaN,Infinity,at+.5])assert.equal(councilSourceClock(value,at,900000),null);
  assert.equal(councilSourceClock(at,at,-1),null);
  assert.equal(councilSourceClock(8640000000000001,8640000000000001,0),null);
});
