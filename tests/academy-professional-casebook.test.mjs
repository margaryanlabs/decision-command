import assert from "node:assert/strict";
import test from "node:test";
import {simulateToyBookSweep,stressToyPerpetual,auditToyTurnover,createProfessionalMemo,TOY_ASKS} from "../src/lib/academy-professional-model.ts";

function close(actual,expected,epsilon=1e-8){assert.ok(Math.abs(actual-expected)<=epsilon,`expected ${expected}, got ${actual}`);}

test("order book sweep matches exact size-weighted fills without inventing liquidity",()=>{
  const s=simulateToyBookSweep(6,10);
  assert.equal(s.filled,6);
  assert.equal(s.unfilled,0);
  assert.equal(s.complete,true);
  close(s.fillNotional,601.3);
  close(s.averagePrice,601.3/6);
  close(s.takerFee,0.6013);
  close(s.slippageBps,((601.3/6)/100.1-1)*10000);
  assert.deepEqual(s.fills,[{price:100.1,size:2},{price:100.2,size:3},{price:100.5,size:1}]);
});

test("order book exposes missing depth, zero extra fills and a finite quoted-only fee",()=>{
  const s=simulateToyBookSweep(20,10);
  assert.equal(s.filled,10);
  assert.equal(s.unfilled,10);
  assert.equal(s.complete,false);
  close(s.fillNotional,1003.3);
  close(s.takerFee,1.0033);
  assert.equal(s.fills.length,3);
  assert.equal(TOY_ASKS.length,3);
});

test("order book input protections reject missing, infinite or incorrectly ordered depth",()=>{
  assert.throws(()=>simulateToyBookSweep(0,10),RangeError);
  assert.throws(()=>simulateToyBookSweep(Number.POSITIVE_INFINITY,10),RangeError);
  assert.throws(()=>simulateToyBookSweep(4,-1),RangeError);
  assert.throws(()=>simulateToyBookSweep(4,10,[]),RangeError);
  assert.throws(()=>simulateToyBookSweep(4,10,[{price:101,size:2},{price:100,size:4}]),RangeError);
  assert.throws(()=>simulateToyBookSweep(4,10,[{price:100,size:NaN}]),RangeError);
});

test("perpetual stress shows explicit costs without predicting liquidation",()=>{
  const x=stressToyPerpetual(100,20,3,10,1);
  assert.equal(x.notional,2000);
  assert.equal(x.marketPnl,-60);
  assert.equal(x.roundTripFees,4);
  close(x.fundingCashFlow,-0.2);
  close(x.hypotheticalResidual,35.8);
  assert.equal(x.liquidationPrice,null);
  assert.equal(x.assumptions,"NO_LIQUIDATION_SIMULATED");
  const receive=stressToyPerpetual(100,20,3,10,-1);
  close(receive.fundingCashFlow,0.2);
  assert.throws(()=>stressToyPerpetual(0,20,3,10,1),RangeError);
  assert.throws(()=>stressToyPerpetual(100,500,3,10,1),RangeError);
});

test("strategy turnover audit compares cost-deducted returns to benchmark, no statistical claims",()=>{
  const a=auditToyTurnover(12,8,20,10);
  close(a.simplifiedCostPercentPoints,4);
  close(a.approximateNetReturnPercent,8);
  close(a.comparisonDeltaPoints,0);
  assert.equal(a.status,"NOT_STATISTICALLY_VALIDATED");
  const b=auditToyTurnover(12,8,40,10);
  close(b.approximateNetReturnPercent,4);
  close(b.comparisonDeltaPoints,-4);
  assert.throws(()=>auditToyTurnover(12,8,2.5,10),RangeError);
  assert.throws(()=>auditToyTurnover(12,8,20,NaN),RangeError);
});

test("research memo explicitly preserves synthetic/local provenance and truncates notes",()=>{
  const m=createProfessionalMemo("research","ru",[12,8,20,10],"Явных доказательств преимущества нет.");
  assert.match(m,/SYNTHETIC EDUCATIONAL SCENARIO/);
  assert.match(m,/LOCAL UNVERIFIED/);
  assert.match(m,/NOT AN EXECUTABLE QUOTE OR VALIDATED ALPHA/);
  assert.match(m,/доказательств/);
  assert.match(m,/approximate_net_return_percent: 8/);
  assert.match(m,/difference_vs_hypothetical_benchmark_points: 0/);
  assert.match(m,/NOT_STATISTICALLY_VALIDATED/);
  const sweep=createProfessionalMemo("execution","en",[6,10],"frozen book");
  assert.match(sweep,/notional: 601\.3/);
  assert.match(sweep,/unfilled: 0/);
  assert.throws(()=>createProfessionalMemo("research","ru",[12,8,20],"x"),RangeError);

  const large=createProfessionalMemo("execution","en",[6,10],"x".repeat(10000));
  assert.ok(large.length<2500);
  assert.throws(()=>createProfessionalMemo("research","ru",[NaN],"x"),RangeError);
});
