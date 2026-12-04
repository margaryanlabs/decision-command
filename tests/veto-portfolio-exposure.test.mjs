import test from "node:test";
import assert from "node:assert/strict";
import {summarizeScenarioExposure} from "../src/domain/veto-portfolio-exposure.ts";
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
test("equal weights yield known HHI and effective count",()=>{
 const r=summarizeScenarioExposure([25,25,25,25],[-20,-10,8,0]);
 near(r.hhi,.25);near(r.effectivePositionCount,4);near(r.topThreeWeightPct,75);
 near(r.grossLossUsd,30);near(r.grossGainUsd,8);near(r.largestLossSharePct,200/3);
 assert.equal(r.covarianceRiskAttribution,false);
});
test("zero allocations do not count and no adverse stress has null loss share",()=>{
 const r=summarizeScenarioExposure([100,0],[10,0]);
 assert.equal(r.positivePositionCount,1);near(r.hhi,1);near(r.effectivePositionCount,1);
 assert.equal(r.largestLossSharePct,null);assert.equal(r.grossLossUsd,0);
});
test("reject malformed or unreconciled weights and overflow",()=>{
 for(const [w,p] of [[[50,40],[-1,0]],[[100,0],[-1,1]],[[101,-1],[0,0]],[[100],[NaN]],[[100],[]],[[],[]],[[50,50],[-Number.MAX_VALUE,-Number.MAX_VALUE]]])
  assert.equal(summarizeScenarioExposure(w,p),null);
});
