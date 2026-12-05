import test from "node:test";
import assert from "node:assert/strict";
import {summarizeScenarioExposure} from "../src/domain/veto-portfolio-exposure.ts";

test("missing weight cannot create a phantom stress position",()=>{
 const weights=[100,,];
 assert.equal(summarizeScenarioExposure(weights,[-10,20]),null);
 assert.equal(summarizeScenarioExposure(weights,[-10,0]),null);
});
test("missing impact cannot omit a loss or produce NaN loss share",()=>{
 assert.equal(summarizeScenarioExposure([50,50],[-10,,]),null);
 assert.equal(summarizeScenarioExposure([50,50],[10,,]),null);
});
test("inherited array values are not explicit position entries",()=>{
 const weights=[100,,];
 Object.setPrototypeOf(weights,Object.assign(Object.create(Array.prototype),{1:0}));
 assert.equal(summarizeScenarioExposure(weights,[-10,0]),null);
});
test("dense unequal positions retain the analytic concentration and stress split",()=>{
 const r=summarizeScenarioExposure([70,20,10],[-70,20,-10]);
 assert.ok(Math.abs(r.hhi-.54)<1e-12);
 assert.ok(Math.abs(r.effectivePositionCount-1/.54)<1e-12);
 assert.equal(r.grossLossUsd,80);
 assert.equal(r.grossGainUsd,20);
 assert.equal(r.largestLossSharePct,87.5);
 assert.equal(r.topThreeWeightPct,100);
});
