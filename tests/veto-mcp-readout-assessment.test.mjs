import test from "node:test";
import assert from "node:assert/strict";
import {assessVetoMcpReadout} from "../src/domain/veto-mcp-readout-assessment.ts";

const NOW=Date.parse("2026-10-14T15:00:10Z");
const iso=(dt=0)=>new Date(NOW+dt).toISOString();
const source=(overrides={})=>({
 kind:"VETO_PUBLIC_READOUT_V1",requestedSymbol:"BTC",checkedAt:iso(-3000),
 source:"VETO_PUBLIC_READ_MODELS",sourceVerified:true,
 authorizesTrade:false,liveExchangeQuoteVerified:false,verifiedLiveTradeDecisionAvailable:false,
 heartbeat:{verified:true,observedAt:iso(-4000)},
 marketState:{verified:true,asOf:iso(-3000),label:"OBSERVE",qualityScore:92},
 marketSafety:{verified:true,asOf:iso(-3000),verdict:"CLEAN",safetyScore:84},
 publishedModelAdmissions:[{direction:"long",publishedAction:"VETO",
  asOf:iso(-3000),expiresAt:iso(6000),modelVersion:"empirical-1",
  confidenceOfModelPct:53,evidenceCoveragePct:87}],
 ...overrides,
});

test("the only RECENT outcome requires dated, source-verified and unexpired public model observations",()=>{
 const out=assessVetoMcpReadout(source(),NOW);
 assert.equal(out.verdict,"RECENT");
 assert.equal(out.publishedObservationCount,1);
 assert.equal(out.expiresAt,iso(6000));
 assert.equal(out.asOf,iso(-3000));
 assert.match(out.reason,/OBSERVATIONS_ONLY/);
});
test("fresh source but no directional admission is NOT a recent published model action",()=>{
 const out=assessVetoMcpReadout(source({publishedModelAdmissions:[]}),NOW);
 assert.equal(out.verdict,"NO_ADMISSION");
 assert.equal(out.publishedObservationCount,0);
 assert.equal(out.expiresAt,null);
});
test("suppressed ENTER action is not a valid current admission",()=>{
 const p=source({publishedModelAdmissions:[{
  direction:"long",publishedAction:null,suppressedDirectionalAction:true,
  asOf:iso(-3000),expiresAt:iso(5000),modelVersion:"empirical-1",
  confidenceOfModelPct:53,evidenceCoveragePct:87
 }]});
 assert.equal(assessVetoMcpReadout(p,NOW).verdict,"NO_ADMISSION");
});
test("model expiry, incorrect side, future timestamp and missing required metrics fail closed",()=>{
 const row=source().publishedModelAdmissions[0];
 for(const bad of [
  {...row,expiresAt:iso(-1)},
  {...row,asOf:iso(2000)},
  {...row,publishedAction:"ENTER_SHORT"},
  {...row,modelVersion:null},
  {...row,confidenceOfModelPct:Infinity},
  {...row,evidenceCoveragePct:-1},
 ]){
  assert.equal(assessVetoMcpReadout(source({publishedModelAdmissions:[bad]}),NOW).verdict,"EXPIRED");
 }
});
test("recent checkedAt alone cannot cure stale heartbeat/safety/state or unverified source",()=>{
 const p=source();
 for(const bad of [
  {sourceVerified:false},
  {heartbeat:{verified:true,observedAt:iso(-50_000)}},
  {marketState:{verified:true,asOf:iso(-20_000)}},
  {marketSafety:{verified:false,asOf:iso(-3000)}},
 ]){
  assert.equal(assessVetoMcpReadout({...p,...bad},NOW).verdict,"INSUFFICIENT");
 }
});
test("source readout older than 30s is expired even when its sourceVerified boolean is true",()=>{
 assert.equal(assessVetoMcpReadout(source({checkedAt:iso(-33_000)}),NOW).verdict,"EXPIRED");
 assert.equal(assessVetoMcpReadout(source({checkedAt:iso(5000)}),NOW).verdict,"EXPIRED");
});
test("unexpected quote/order authority flags or wrong ticker/data provenance are rejected",()=>{
 const p=source();
 for(const bad of [
  {authorizesTrade:true},
  {liveExchangeQuoteVerified:true},
  {verifiedLiveTradeDecisionAvailable:true},
  {requestedSymbol:"ETH"},
  {source:"UNKNOWN"},
  {kind:"NOT_VETO"},
  {publishedModelAdmissions:"not an array"},
 ])assert.equal(assessVetoMcpReadout({...p,...bad},NOW).verdict,"UNAVAILABLE");
});
