import assert from "node:assert/strict";
import test from "node:test";
import {simulateSnapshotExecution,simulateLinearPerpIllustration} from "../src/domain/education/execution-math.ts";

const bids=[{price:100.00,size:2},{price:99.90,size:3},{price:99.60,size:5}];
const asks=[{price:100.10,size:2},{price:100.20,size:3},{price:100.50,size:5}];
const book=(overrides={})=>simulateSnapshotExecution({side:"buy",quantity:6,bids,asks,takerFeeBps:10,...overrides});

test("six-unit market buy sweeps multiple ask levels and computes executed VWAP",()=>{
  const r=book();
  assert.equal(r.filled,6);
  assert.equal(r.remaining,0);
  assert.ok(Math.abs(r.grossNotional-601.3)<1e-10);
  assert.ok(Math.abs(r.averagePrice-601.3/6)<1e-10);
  assert.ok(r.slippageBps>0);
  assert.ok(Math.abs(r.fee-.6013)<1e-10);
  assert.ok(Math.abs(r.totalCash-601.9013)<1e-10);
  assert.deepEqual(r.fills.map(f=>f.size),[2,3,1]);
});

test("sell market order consumes bids descending and signed slippage is adverse",()=>{
  const r=book({side:"sell",quantity:6});
  assert.deepEqual(r.fills.map(f=>f.price),[100,99.9,99.6]);
  assert.ok(Math.abs(r.grossNotional-(200+299.7+99.6))<1e-8);
  assert.ok(r.slippageBps>0);
  assert.ok(r.totalCash<r.grossNotional);
});

test("demand beyond snapshot shows partial execution without inventing quotes",()=>{
  const r=book({quantity:20,takerFeeBps:0});
  assert.equal(r.filled,10);
  assert.equal(r.remaining,10);
  assert.equal(r.partial,true);
  assert.equal(r.fills.length,3);
});

test("bid ask relative spread uses midpoint not last trade",()=>{
  const r=book({quantity:1});
  assert.ok(Math.abs(r.spreadBps-((100.1-100)/100.05*10000))<1e-9);
  assert.equal(r.bestAsk,100.1);
  assert.equal(r.bestBid,100);
});

test("zero-depth and malformed levels yield no synthetic fills",()=>{
  const r=book({asks:[{price:NaN,size:10},{price:100,size:-3}],quantity:5});
  assert.equal(r.filled,0);
  assert.equal(r.remaining,5);
  assert.equal(r.averagePrice,null);
  assert.equal(r.slippageBps,null);
});

test("input levels are sorted by price and duplicate levels aggregated",()=>{
  const r=book({quantity:3,asks:[{price:100.5,size:10},{price:100.1,size:1},{price:100.1,size:2}]});
  assert.equal(r.fills.length,1);
  assert.equal(r.fills[0].price,100.1);
  assert.equal(r.fills[0].size,3);
});

test("toy long leverage scenario separates price loss fees and funding",()=>{
  const r=simulateLinearPerpIllustration({marginUsd:100,leverage:20,adverseMovePct:3,
    feeBpsEachSide:10,fundingPctPerInterval:.01,intervals:1});
  assert.equal(r.notional,2000);
  assert.equal(r.grossPriceLoss,60);
  assert.equal(r.entryExitFees,4);
  assert.ok(Math.abs(r.longFundingPaid-.2)<1e-10);
  assert.ok(Math.abs(r.totalLongLoss-64.2)<1e-10);
  assert.ok(Math.abs(r.hypotheticalRemainingMargin-35.8)<1e-10);
  assert.equal(Object.hasOwn(r,"liquidationPrice"),false);
});

test("negative funding means receipt for the modelled long",()=>{
  const r=simulateLinearPerpIllustration({marginUsd:100,leverage:5,adverseMovePct:0,
    feeBpsEachSide:0,fundingPctPerInterval:-.02,intervals:2});
  assert.ok(Math.abs(r.longFundingPaid+.2)<1e-10);
  assert.ok(Math.abs(r.totalLongLoss+.2)<1e-10);
});

test("nonfinite and extreme inputs are bounded",()=>{
  const r=simulateLinearPerpIllustration({marginUsd:NaN,leverage:Infinity,adverseMovePct:-10,
    feeBpsEachSide:10000,fundingPctPerInterval:NaN,intervals:-1});
  assert.equal(r.marginUsd,1);
  assert.equal(r.leverage,1);
  assert.equal(r.adverseMovePct,0);
  assert.equal(r.feeBpsEachSide,500);
  assert.equal(r.fundingPctPerInterval,-5);
  assert.equal(r.intervals,0);
  assert.ok(Number.isFinite(r.totalLongLoss));
});
