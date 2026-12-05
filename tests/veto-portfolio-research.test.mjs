import test from "node:test";
import assert from "node:assert/strict";
import {researchPortfolio} from "../src/domain/veto-portfolio-research.ts";
const cutoffMs=Date.parse("2026-12-01T12:00:00Z"),availableMs=cutoffMs-1000,receiptId="a".repeat(64);
const scope={actorId:"actor-a",portfolioId:"portfolio-a",cutoffMs,availableMs,currency:"USD",receiptId};
const archive={ownerId:"actor-a",portfolioId:"portfolio-a",receiptId,availableMs,currency:"USD",
 valuationsCsv:"date,value,external_flow\n2026-11-28,100,0\n2026-11-29,160,50\n2026-11-30,144,0",
 benchmarkCsv:"date,total_return_index,currency\n2026-11-28,100,USD\n2026-11-30,105,USD",
 stress:{date:"2026-11-30",positions:[{instrumentId:"a",valueUsd:100,shockPct:-20},{instrumentId:"b",valueUsd:44,shockPct:-10}]}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
test("flow-adjusted TWR, drawdown, benchmark and explicit stress",()=>{
 const r=researchPortfolio(scope,archive);assert.equal(r.state,"OBSERVED");near(r.performance.timeWeightedReturn,-.01);
 near(r.performance.maxDrawdown,.1);near(r.performance.netPerformance,-6);near(r.benchmark.excessReturn,-.06);
 near(r.stress.pnlUsd,-24.4);near(r.stress.stressedTotalUsd,119.6);assert.equal(r.stress.state,"HYPOTHETICAL");
 assert.equal(r.tailRisk.status,"insufficient");assert.equal(r.correlation,null);assert.equal(r.authorizesTrade,false);
 assert.equal(Object.hasOwn(r,"actorId"),false);assert.equal(Object.hasOwn(r.performance,"history"),false);
});
test("cross actor, portfolio, currency and receipt mismatch return no private values",()=>{
 for(const extra of [{ownerId:"actor-b"},{portfolioId:"other"},{currency:"EUR"},{receiptId:"b".repeat(64)},{availableMs:availableMs-1}]){
  const r=researchPortfolio(scope,{...archive,...extra});assert.equal(r.reason,"SCOPE_MISMATCH");assert.equal(r.performance,null);
 }
 assert.equal(researchPortfolio(scope,null).reason,"MISSING_ARCHIVE");
});
test("future or unfinished daily marks and invalid CSV are rejected",()=>{
 assert.equal(researchPortfolio(scope,{...archive,valuationsCsv:archive.valuationsCsv+"\n2026-12-01,150,0"}).reason,"AFTER_CUTOFF");
 assert.equal(researchPortfolio(scope,{...archive,valuationsCsv:"bad"}).reason,"INVALID_VALUATIONS");
 assert.equal(researchPortfolio({...scope,availableMs:cutoffMs+1},archive).reason,"INVALID_SCOPE");
});
test("optional benchmark and stress fail independently without suppressing actuals",()=>{
 for(const benchmarkCsv of [archive.benchmarkCsv+"\n2026-12-02,110,USD",archive.benchmarkCsv.replaceAll("USD","EUR"),null]){
  const r=researchPortfolio(scope,{...archive,benchmarkCsv});assert.equal(r.state,"OBSERVED");assert.equal(r.benchmark,null);
 }
 for(const stress of [{...archive.stress,date:"2026-11-29"},{...archive.stress,positions:archive.stress.positions.slice(0,1)},{...archive.stress,positions:[{instrumentId:"a",valueUsd:144,shockPct:-110}]}])
  assert.equal(researchPortfolio(scope,{...archive,stress}).stress,null);
});

test("reconciled stress exposes concentration and gross stress attribution without positions or actor IDs",()=>{
 const r=researchPortfolio(scope,archive),e=r.stress.exposure;
 const hhi=(100/144)**2+(44/144)**2;
 near(e.hhi,hhi);near(e.effectivePositionCount,1/hhi);near(e.topThreeWeightPct,100);
 near(e.grossLossUsd,24.4);near(e.grossGainUsd,0);near(e.largestLossSharePct,20/24.4*100);
 assert.equal(e.positivePositionCount,2);assert.equal(e.covarianceRiskAttribution,false);
 assert.equal(e.basis,"RECONCILED_SCENARIO_POSITIONS");
 assert.equal(Object.hasOwn(e,"positions"),false);
 assert.equal(researchPortfolio(scope,{...archive,ownerId:"actor-b"}).stress,null);
 const mixed={...archive,stress:{...archive.stress,positions:[archive.stress.positions[0],{...archive.stress.positions[1],shockPct:10}]}};
 const m=researchPortfolio(scope,mixed).stress;
 near(m.exposure.grossLossUsd,20);near(m.exposure.grossGainUsd,4.4);near(m.pnlUsd,-15.6);
});
