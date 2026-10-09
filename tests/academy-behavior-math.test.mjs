import assert from "node:assert/strict";
import test from "node:test";
import {framingExperiment,sunkCostExperiment,turnoverFrictionExperiment} from "../src/domain/education/behavior-math.ts";

test("gain vs loss frame have identical distribution of final wealth",()=>{
  const a=framingExperiment("gain"),b=framingExperiment("loss");
  assert.equal(a.sureFinalWealth,300);
  assert.equal(b.sureFinalWealth,300);
  assert.equal(a.lotteryFinalHigh,600);
  assert.equal(b.lotteryFinalHigh,600);
  assert.equal(a.lotteryFinalLow,0);
  assert.equal(b.lotteryFinalLow,0);
  assert.equal(a.sureExpectedWealth,a.lotteryExpectedWealth);
  assert.equal(b.sureExpectedWealth,b.lotteryExpectedWealth);
  assert.equal(a.lotteryExpectedWealth,b.lotteryExpectedWealth);
});
test("risky lottery is NOT misrepresented as equally riskless",()=>{
  const x=framingExperiment("gain");
  assert.notEqual(x.lotteryFinalHigh,x.lotteryFinalLow);
  assert.equal(x.sureFinalWealth,x.sureExpectedWealth);
});
test("sunk history does not alter identical forward flows",()=>{
  const a=sunkCostExperiment(0,160,120);
  const b=sunkCostExperiment(500,160,120);
  assert.equal(a.incrementalFutureNet,40);
  assert.equal(b.incrementalFutureNet,40);
  assert.equal(a.lifetimeAccountingNet,40);
  assert.equal(b.lifetimeAccountingNet,-460);
  assert.equal(a.forwardValueKnown,false);
});
test("past expense can never be silently inferred as a guaranteed future loss",()=>{
  const x=sunkCostExperiment(200,0,120);
  assert.equal(x.incrementalFutureNet,-120);
  assert.equal(x.lifetimeAccountingNet,-320);
});
test("five and thirty round trips at 20bps of constant base yield 1% and 6%",()=>{
  const x=turnoverFrictionExperiment(5,30,20,1000);
  assert.equal(x.fewCostPctOfFixedBase,1);
  assert.equal(x.manyCostPctOfFixedBase,6);
  assert.equal(x.fewFee,10);
  assert.equal(x.manyFee,60);
  assert.equal(x.difference,50);
  assert.equal(x.simulatedReturn,false);
});
test("zero cycles and zero fees never fabricate trading costs",()=>{
  assert.equal(turnoverFrictionExperiment(0,0,20,1000).manyFee,0);
  assert.equal(turnoverFrictionExperiment(5,30,0,1000).manyFee,0);
});
test("invalid nonfinite model inputs are bounded",()=>{
  const x=sunkCostExperiment(NaN,Infinity,-100);
  assert.equal(x.past,0);
  assert.equal(x.revenue,0);
  assert.equal(x.cost,0);
  const y=turnoverFrictionExperiment(-10,Infinity,NaN,-5);
  assert.equal(y.few,0);
  assert.equal(y.many,0);
  assert.equal(y.feeBps,0);
  assert.equal(y.base,0);
  assert.ok(Number.isFinite(y.difference));
});
