import assert from "node:assert/strict";
import test from "node:test";
import { calculateRiskLab } from "../src/domain/education/risk-math.ts";

const base={
  capital:100, incomeTarget:1000, leverage:20, adverseMovePct:1,
  feeBpsPerSide:10, winRatePct:60, averageWin:10, averageLoss:20,
};

test("100 USD cannot produce 1000 USD monthly income without 1000% return",()=>{
  const x=calculateRiskLab(base);
  assert.equal(x.requiredMonthlyReturnPct,1000);
  assert.equal(x.notional,2000);
});

test("20x leverage magnifies a 1% adverse price move to a 20 USD loss before costs",()=>{
  const x=calculateRiskLab(base);
  assert.equal(x.grossLoss,20);
  assert.equal(x.roundTripFees,4);
  assert.equal(x.totalLoss,24);
  assert.equal(x.illustrativeEquityAfter,76);
  assert.equal(x.lossAsPercentOfMargin,24);
});

test("edge is negative after round trip fees even with a 60 percent win rate",()=>{
  const x=calculateRiskLab(base);
  assert.equal(x.expectancy,-6);
});

test("zero leverage requested is constrained to a minimum 1x",()=>{
  const x=calculateRiskLab({...base,leverage:0});
  assert.equal(x.leverage,1);
  assert.equal(x.notional,100);
});

test("nonfinite inputs cannot emit nonfinite values",()=>{
  const x=calculateRiskLab({...base,capital:NaN,leverage:Infinity,adverseMovePct:-3});
  assert.equal(x.capital,1);
  assert.equal(x.leverage,1);
  assert.equal(x.adverseMovePct,0);
  assert.ok(Number.isFinite(x.requiredMonthlyReturnPct));
  assert.ok(Number.isFinite(x.expectancy));
});

test("break-even win rate may exceed 100% when fees exceed payoff",()=>{
  const x=calculateRiskLab({...base,leverage:100,feeBpsPerSide:500,averageWin:1,averageLoss:1});
  assert.ok(x.breakEvenWinRatePct>100);
});

test("changing win rate changes expectancy even when notional stays fixed",()=>{
  const a=calculateRiskLab({...base,winRatePct:40});
  const b=calculateRiskLab({...base,winRatePct:60});
  assert.equal(a.notional,b.notional);
  assert.ok(b.expectancy>a.expectancy);
});
