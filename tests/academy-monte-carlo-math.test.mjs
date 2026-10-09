import assert from "node:assert/strict";
import test from "node:test";
import {kellyFraction,simulateRiskPaths} from "../src/domain/education/monte-carlo-math.ts";
const base={winProbabilityPct:55,stakePct:5,payoutMultiple:1,feeBpsOfEquity:10,tradeCount:80,seed:42};

test("seeded Monte Carlo is reproducible across all reported outcomes",()=>{
  const a=simulateRiskPaths(base,400),b=simulateRiskPaths(base,400);
  assert.deepEqual(a.paths,b.paths);
  assert.deepEqual(a.bands,b.bands);
  assert.equal(a.terminalVaR95LossPct,b.terminalVaR95LossPct);
  assert.equal(a.hitCount,b.hitCount);
  assert.equal(a.verdict,"NOT_A_FORECAST");
});
test("all wins: capital compounds and tail-loss quantiles are negative gains",()=>{
  const x=simulateRiskPaths({...base,winProbabilityPct:100,stakePct:10,feeBpsOfEquity:0,tradeCount:2},400);
  assert.ok(Math.abs(x.terminalMedianEquity-121)<1e-9);
  assert.ok(Math.abs(x.expectedTerminalEquity-121)<1e-9);
  assert.ok(Math.abs(x.terminalVaR95LossPct+21)<1e-9);
  assert.ok(Math.abs(x.terminalES95LossPct+21)<1e-9);
  assert.equal(x.pathHitRatePct,0);
  assert.equal(x.averageMaxDrawdownPct,0);
});
test("all losses: equity crosses 50 of initial, without claiming bankruptcy",()=>{
  const x=simulateRiskPaths({...base,winProbabilityPct:0,stakePct:25,feeBpsOfEquity:0,tradeCount:3},400);
  const terminal=100*.75**3;
  assert.ok(Math.abs(x.terminalMedianEquity-terminal)<1e-9);
  assert.equal(x.pathHitRatePct,100);
  assert.equal(x.hitCount,400);
  assert.ok(Math.abs(x.terminalES95LossPct-(100-terminal))<1e-9);
  assert.ok(x.paths.every(p=>p.hitHalfInitial));
});
test("95% ES is at least the 95% VaR for terminal loss sorted ascending",()=>{
  const x=simulateRiskPaths(base,400);
  assert.ok(x.terminalES95LossPct>=x.terminalVaR95LossPct-1e-10);
  assert.equal(x.paths.length,400);
  assert.equal(x.bands[0]?.step,0);
  assert.equal(x.bands.at(-1)?.step,80);
  assert.ok(x.bands.every(v=>v.p10<=v.p50&&v.p50<=v.p90));
});
test("fees cannot increase wealth for each identical path outcome",()=>{
  const a=simulateRiskPaths({...base,feeBpsOfEquity:0},400);
  const b=simulateRiskPaths({...base,feeBpsOfEquity:50},400);
  assert.ok(b.paths.every((p,i)=>p.terminalEquity<=a.paths[i]!.terminalEquity+1e-10));
  assert.ok(b.expectedTerminalEquity<=a.expectedTerminalEquity);
});
test("Kelly formula is the binary full-loss no-fee theoretical expression",()=>{
  assert.ok(Math.abs(kellyFraction(55,1)-.10)<1e-12);
  assert.ok(Math.abs(kellyFraction(49,1)+.02)<1e-12);
  assert.ok(Math.abs(kellyFraction(40,2)-.10)<1e-12);
});
test("all-round multipliers and arithmetic expected return are consistent",()=>{
  const x=simulateRiskPaths(base,400);
  assert.ok(Math.abs(x.winMultiplier-1.049)<1e-12);
  assert.ok(Math.abs(x.lossMultiplier-.949)<1e-12);
  assert.ok(Math.abs(x.expectedOneRoundReturnPct-0.4)<1e-12);
});
test("invalid values clamp and remain finite; no exchange liquidation price",()=>{
  const x=simulateRiskPaths({winProbabilityPct:NaN,stakePct:Infinity,payoutMultiple:-10,feeBpsOfEquity:9999,tradeCount:0,seed:NaN},2);
  assert.equal(x.config.winProbabilityPct,0);
  assert.equal(x.config.stakePct,0);
  assert.equal(x.config.payoutMultiple,.2);
  assert.equal(x.config.feeBpsOfEquity,100);
  assert.equal(x.config.tradeCount,1);
  assert.equal(x.n,20);
  assert.ok(Number.isFinite(x.terminalMedianEquity));
  assert.equal(Object.hasOwn(x,"liquidationPrice"),false);
  assert.equal(Object.hasOwn(x,"bankruptcyProbability"),false);
});
