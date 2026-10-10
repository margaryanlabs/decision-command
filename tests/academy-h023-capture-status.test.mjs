import test from "node:test";
import assert from "node:assert/strict";
import {parseH023Status,h023Coverage} from "../src/domain/education/h023-capture-status.ts";
const START="2026-10-11T00:00:00Z",END="2026-12-10T00:00:00Z";
function row(){
 return {
 schemaVersion:1,protocol:"veto-h023-external-capture-v1",
 experimentId:"H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1",
 sourceAuthority:"PROVIDER_PUBLIC_API_UNATTESTED",
 researchAuthority:"NOT_VALIDATED",liveTradingEnabled:false,
 sourceClock:"2026-10-10T17:50:00Z",windowStart:START,
 windowEndExclusive:END,runStatus:"OPT_IN_COLLECTION_NOT_CERTIFIED",
 venues:[
  {venue:"COINBASE",instrument:"BTC-USD",observations:0,lastBarOpen:null,lastIngestedAt:null},
  {venue:"OKX",instrument:"BTC-USDT",observations:0,lastBarOpen:null,lastIngestedAt:null},
 ],
 };
}
test("H023 fail-closed public counts are not invented before first future hour",()=>{
 const s=parseH023Status(row());
 const coverage=h023Coverage(s);
 assert.equal(coverage.observed,0);
 assert.equal(coverage.eligibleHoursElapsed,0);
 assert.equal(coverage.anyEvidence,false);
 assert.equal(coverage.verifiedTradingEdge,false);
});
test("actual source receipts require being within 1-15 minutes of just-closed bar",()=>{
 const s=row();
 s.sourceClock="2026-10-11T01:04:00Z";
 s.venues[0]={...s.venues[0],observations:1,lastBarOpen:START,lastIngestedAt:"2026-10-11T01:03:00Z"};
 const p=parseH023Status(s);
 assert.equal(h023Coverage(p).eligibleHoursElapsed,1);
 assert.equal(h023Coverage(p).observed,1);
 assert.equal(h023Coverage(p).coveragePct,50);
 s.venues[0].lastIngestedAt="2026-10-11T01:30:00Z";
 assert.throws(()=>parseH023Status(s),/SOURCE_RECEIPT_CHRONOLOGY/);
});
test("counts cannot be promoted into a signed source or validated alpha",()=>{
 for(const change of [
  {researchAuthority:"VALIDATED"},{liveTradingEnabled:true},
  {sourceAuthority:"SIGNED_EXCHANGE"},{runStatus:"COMPLETE_VALIDATED"},
  {schemaVersion:2},{experimentId:"SOME_OTHER_EXPERIMENT"},
 ]){
  assert.throws(()=>parseH023Status({...row(),...change}),/UNTRUSTED_PUBLIC_STATUS/);
 }
});
test("the two fixed quotes are immutable and missing timestamps are not zero-filled",()=>{
 const x=row();x.venues.reverse();
 assert.throws(()=>parseH023Status(x),/UNTRUSTED_VENUE_RECORD/);
 const y=row();y.venues[0].observations=1;
 assert.throws(()=>parseH023Status(y),/UNTRUSTED_VENUE_RECORD/);
 const z=row();z.venues[0].venue="BINANCE";
 assert.throws(()=>parseH023Status(z),/UNTRUSTED_VENUE_RECORD/);
});
test("elapsed wall clock is not equivalent to evidence capture",()=>{
 const s=row();s.sourceClock="2026-12-12T00:00:00Z";
 const a=h023Coverage(parseH023Status(s));
 assert.equal(a.eligibleHoursElapsed,1440);
 assert.equal(a.observed,0);
 assert.equal(a.coveragePct,0);
 assert.equal(a.missingOrNotYetCaptured,2880);
});
