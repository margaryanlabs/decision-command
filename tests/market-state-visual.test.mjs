import assert from "node:assert/strict";
import test from "node:test";
import { projectPublicMarketMatrix } from "../src/domain/market-state-visual.ts";

const now=Date.parse("2026-10-10T14:00:00Z");
const row=(changes={})=>({
  symbol:"BTC",event_ts:new Date(now-2_000).toISOString(),market_state:"OBSERVE",
  data_quality_status:"GOOD",data_quality_score:95.5,safety_score:81,
  ...changes,
});

test("public matrix shows only freshness-qualified actual worker states",()=>{
  const cells=projectPublicMarketMatrix([row()],{BTC:true},["BTC","ETH"],now);
  assert.equal(cells[0].state,"OBSERVE");
  assert.equal(cells[0].verified,true);
  assert.equal(cells[0].quality,95.5);
  assert.equal(cells[0].safety,81);
  assert.equal(cells[1].state,"UNAVAILABLE");
  assert.equal(cells[1].quality,null);
  assert.equal(cells[1].reason,"NOT_OBSERVED");
});

test("stale, untrusted and future market observations fail closed",()=>{
  for(const sample of [row({event_ts:new Date(now-16_000).toISOString()}),row({event_ts:new Date(now+12_000).toISOString()}),row({market_state:"FAKE"})]){
    const [result]=projectPublicMarketMatrix([sample],{BTC:true},["BTC"],now);
    assert.equal(result.verified,false);
    assert.equal(result.state,"UNAVAILABLE");
    assert.equal(result.quality,null);
    assert.equal(result.safety,null);
  }
  const [untrusted]=projectPublicMarketMatrix([row()],{BTC:false},["BTC"],now);
  assert.equal(untrusted.state,"UNAVAILABLE");
});

test("NO_DATA is allowed as observed fail-closed state, but cannot carry quality graphics",()=>{
  const [result]=projectPublicMarketMatrix([row({market_state:"NO_DATA",data_quality_score:0})],{BTC:true},["BTC"],now);
  assert.equal(result.verified,true);
  assert.equal(result.state,"NO_DATA");
  assert.equal(result.quality,null);
  assert.equal(result.safety,null);
});

test("invalid and out-of-range quality never masquerades as 0 or 100",()=>{
  const [result]=projectPublicMarketMatrix([row({data_quality_score:Infinity,safety_score:101})],{BTC:true},["BTC"],now);
  assert.equal(result.quality,null);
  assert.equal(result.safety,null);
});
