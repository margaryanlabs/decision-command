import test from "node:test";
import assert from "node:assert/strict";
import {cashAwarePortfolio,cashAwareRebalance,cashAwarePolicy} from "../src/domain/veto-portfolio-cash.ts";
const positions=[{instrumentId:"A",baseUsd:600,proposedUsd:400,shockPct:-20},{instrumentId:"B",baseUsd:200,proposedUsd:300,shockPct:0}];
const cash={baseUsd:200,proposedUsd:300};
test("cash included in total NAV, but excluded from holding concentration count",()=>{
  const r=cashAwarePortfolio(positions,cash);
  assert.equal(r.base.total,1000);assert.deepEqual(r.base.weights,[60,20]);assert.equal(r.base.cashWeightPct,20);assert.equal(r.base.returnPct,-12);assert.equal(r.base.effectiveHoldings,1.6);
  assert.equal(r.proposed.total,1000);assert.equal(r.proposed.largestWeightPct,40);assert.equal(r.proposed.returnPct,-8);assert.equal(r.turnoverPct,20);assert.equal(r.authorizesTrade,false);
});
test("cash transfers are not trades and fees use only actual security turnover",()=>{
  const r=cashAwareRebalance(positions,cash,10);
  assert.equal(r.buys,100);assert.equal(r.sells,200);assert.equal(r.grossTradedUsd,300);assert.equal(r.feeUsd,.3);assert.equal(r.cashAfterFees,299.7);assert.equal(r.additionalCashRequiredUsd,0);assert.ok(Math.abs(r.cashTargetShortfallUsd-.3)<1e-9);
});
test("all cash can fund purchases; negative post-fee cash is a shortfall",()=>{
  const r=cashAwareRebalance([{instrumentId:"A",baseUsd:0,proposedUsd:1000,shockPct:-20}],{baseUsd:1000,proposedUsd:0},10);
  assert.equal(r.buys,1000);assert.equal(r.sells,0);assert.equal(r.feeUsd,1);assert.equal(r.cashAfterFees,-1);assert.equal(r.additionalCashRequiredUsd,1);
});
test("policy uses total NAV and does not count cash as a risky position",()=>{
  const r=cashAwarePolicy(positions,cash,{maxWeightPct:40,maxStressLossPct:8,maxTurnoverPct:20});
  assert.equal(r.status,"WITHIN_LIMITS");assert.deepEqual(r.checks.map(c=>c.value),[40,8,20]);
  const allCash=cashAwarePolicy([],{baseUsd:1000,proposedUsd:1000},{maxWeightPct:0,maxStressLossPct:0,maxTurnoverPct:0});
  assert.equal(allCash.status,"WITHIN_LIMITS");assert.equal(allCash.base.effectiveHoldings,null);
});
test("mismatched funding and invalid allocations do not certify turnover",()=>{
  assert.equal(cashAwareRebalance(positions,{...cash,proposedUsd:400},10),null);
  assert.equal(cashAwarePolicy(positions,{...cash,proposedUsd:400},{maxWeightPct:100,maxStressLossPct:100,maxTurnoverPct:100}).status,"INCOMPLETE");
  for(const invalid of [-1,NaN,Infinity])assert.equal(cashAwarePortfolio(positions,{...cash,baseUsd:invalid}),null);
  assert.equal(cashAwarePortfolio([positions[0],positions[0]],cash),null);
});
