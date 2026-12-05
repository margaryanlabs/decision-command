import test from "node:test";
import assert from "node:assert/strict";
import {assessVetoMcpReadout} from "../src/domain/veto-mcp-readout-assessment.ts";
const NOW=Date.parse("2026-12-04T12:00:00Z"), at=ms=>new Date(NOW+ms).toISOString();
const row={direction:"long",publishedAction:"WAIT",asOf:at(-1000),expiresAt:at(20000),modelVersion:"v1",confidenceOfModelPct:50,evidenceCoveragePct:90};
const packet={kind:"VETO_PUBLIC_READOUT_V1",requestedSymbol:"BTC",source:"VETO_PUBLIC_READ_MODELS",checkedAt:at(0),sourceVerified:true,authorizesTrade:false,liveExchangeQuoteVerified:false,verifiedLiveTradeDecisionAvailable:false,heartbeat:{verified:true,observedAt:at(-1000)},marketState:{verified:true,asOf:at(0)},marketSafety:{verified:true,asOf:at(0)},publishedModelAdmissions:[row]};
const assess=(patch={})=>assessVetoMcpReadout({...packet,...patch},NOW);
test("missing explicit admission expiry is not recent",()=>{
 assert.equal(assess({publishedModelAdmissions:[{...row,expiresAt:undefined}]}).verdict,"EXPIRED");
});
test("readout expiry respects admission age and heartbeat age",()=>{
 assert.equal(assess({publishedModelAdmissions:[{...row,asOf:at(-19000)}]}).expiresAt,at(1000));
 assert.equal(assess({heartbeat:{verified:true,observedAt:at(-44500)}}).expiresAt,at(500));
});
test("contradictory suppression flag cannot expose a published action",()=>{
 assert.equal(assess({publishedModelAdmissions:[{...row,publishedAction:"ENTER_LONG",suppressedDirectionalAction:true}]}).verdict,"EXPIRED");
 assert.equal(assess({publishedModelAdmissions:[{...row,publishedAction:null,suppressedDirectionalAction:true}]}).verdict,"NO_ADMISSION");
});
test("ordinary fresh observation still works",()=>{
 const r=assess();assert.equal(r.verdict,"RECENT");assert.equal(r.expiresAt,at(15000));assert.equal(r.publishedObservationCount,1);
});
