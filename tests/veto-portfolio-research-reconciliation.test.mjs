import test from "node:test";
import assert from "node:assert/strict";
import {researchPortfolio} from "../src/domain/veto-portfolio-research.ts";
const cutoffMs=Date.parse("2026-12-01T12:00:00Z"), availableMs=cutoffMs-1000, receiptId="a".repeat(64);
const scope={actorId:"a",portfolioId:"p",cutoffMs,availableMs,currency:"USD",receiptId};
function scenario(closingValue, positionValue){
 return researchPortfolio(scope,{ownerId:scope.actorId,portfolioId:scope.portfolioId,receiptId,availableMs,currency:"USD",
  valuationsCsv:`date,value,external_flow\n2026-11-29,100,0\n2026-11-30,${closingValue},0`,benchmarkCsv:null,
  stress:{date:"2026-11-30",positions:[{instrumentId:"asset",valueUsd:positionValue,shockPct:-20}]}});
}
test("a tiny portfolio cannot admit a disproportionately large stress allocation",()=>{
 const r=scenario(.0001,.004);
 assert.equal(r.state,"OBSERVED");
 assert.equal(r.stress,null);
});
test("a zero closing NAV cannot admit positive stress capital",()=>{
 const r=scenario(0,.001);
 assert.equal(r.state,"OBSERVED");
 assert.equal(r.stress,null);
});
test("bounded rounding residuals and exact small positions remain admissible",()=>{
 for(const [nav,value] of [[100,100.004],[.01,.01],[1,.99995]]){
  const r=scenario(nav,value);
  assert.equal(r.state,"OBSERVED");
  assert.ok(r.stress);
 }
 assert.equal(scenario(100,100.006).stress,null);
});
