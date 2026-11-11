import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
 validateValidationCandles,validateStrategies,VALIDATION_COST_PRESETS,
 RESEARCH_STRATEGIES,
} from "../src/domain/veto-charts-v113-validation.ts";
const SPAN=14_400_000,BASE=Date.UTC(2026,0,1);
function candles(n=480){
 return Array.from({length:n},(_,i)=>{
  const open=100*(1+i*.0003),close=open*(1+.0001);
  return {openTime:BASE+i*SPAN,closeTime:BASE+(i+1)*SPAN-1,
   open,close,high:close*1.002,low:open*.998,volume:30+i,trades:15+i};
 });
}
const when=(list)=>list.at(-1).closeTime+1;
const run=(bars,costs=VALIDATION_COST_PRESETS.base)=>validateStrategies(bars,{
 symbol:"BTC",interval:"4h",asOf:when(bars),costs,
});
test("V113 source validation rejects duplicate, missing and corrupt candles",()=>{
 const good=candles();
 assert.equal(validateValidationCandles(good,SPAN,when(good)).valid,true);
 const duplicate=candles();duplicate[45]={...duplicate[44]};
 assert.equal(validateValidationCandles(duplicate,SPAN,when(duplicate)).valid,false);
 const gap=candles();gap.splice(80,1);
 assert.equal(validateValidationCandles(gap,SPAN,when(gap)).reason,"CORRUPT_OR_GAPPED_OHLCV");
 const future=candles();future[300]={...future[300],openTime:future[300].openTime+SPAN*2};
 assert.equal(validateValidationCandles(future,SPAN,when(future)).valid,false);
 const malformed=candles();malformed[22]={...malformed[22],high:malformed[22].open*.5};
 assert.equal(validateValidationCandles(malformed,SPAN,when(malformed)).valid,false);
});
test("V113 uses only COMPLETED candles and blocks insufficient history",()=>{
 const bars=candles(279);
 assert.equal(run(bars).status,"INSUFFICIENT_HISTORY");
 const complete=candles(480),asOf=complete[478].closeTime+1;
 const source=validateValidationCandles(complete,SPAN,asOf);
 assert.equal(source.closed.length,479);
 assert.ok(source.closed.every(c=>c.closeTime<asOf));
});
test("V113 always discloses it cannot certify real capital or funding",()=>{
 const report=run(candles());
 assert.equal(report.status,"RESEARCH_ONLY");
 assert.equal(report.independentProof,false);
 assert.equal(report.eligibleForLive,false);
 assert.equal(report.usesRealFunding,false);
 assert.deepEqual(report.results.map(r=>r.strategy),RESEARCH_STRATEGIES);
 assert.ok(report.results.every(r=>r.folds.length===3));
});
test("V113 walk-forward windows are non-overlapping; no future leaks into earlier folds",()=>{
 const original=candles(),altered=candles();
 // Final closed bar changes; first TWO historical test windows must remain identical.
 altered[479]={...altered[479],high:altered[479].high*1.5,
  close:altered[479].close*1.4};
 const before=run(original),after=run(altered);
 assert.equal(before.status,"RESEARCH_ONLY");
 assert.equal(after.status,"RESEARCH_ONLY");
 for(let i=0;i<before.results.length;i++){
  assert.deepEqual(before.results[i].folds.slice(0,2),after.results[i].folds.slice(0,2));
  assert.equal(before.results[i].folds[0].endAt<before.results[i].folds[1].startAt,true);
  assert.equal(before.results[i].folds[1].endAt<before.results[i].folds[2].startAt,true);
 }
});
test("V113 stop-first priority is conservative for ambiguous single-bar OHLC",()=>{
 const bars=candles();
 const i=241;const bar=bars[i];
 bars[i]={...bar,high:bar.open*1.12,low:bar.open*.88};
 const report=run(bars),momentum=report.results.find(r=>r.strategy==="MOMENTUM_PROXY");
 assert.ok(momentum);
 assert.ok(momentum.trades.some(t=>t.reason==="STOP"&&t.stopFirst),
   "stop wins when the same completed bar touches both thresholds");
});
test("V113 cost stress is not a free alpha boost; control is one passive entry per fold",()=>{
 const b=candles();
 const cheap=run(b,{feeBps:0,slippageBps:0,fundingBpsPer8h:0});
 const costly=run(b,{feeBps:30,slippageBps:30,fundingBpsPer8h:10});
 const passiveA=cheap.results.find(r=>r.strategy==="BUY_HOLD");
 const passiveB=costly.results.find(r=>r.strategy==="BUY_HOLD");
 assert.equal(passiveA.closedTrades,3);
 assert.equal(passiveB.closedTrades,3);
 assert.ok(passiveB.sumNetUsd<passiveA.sumNetUsd);
 assert.ok(passiveB.estimatedFundingUsd>0);
 assert.ok(costly.results.every(r=>r.folds.every(f=>Number.isFinite(f.endEquity))));
});
test("V113 cannot run with arbitrary asset or unrealistic cost assumptions",()=>{
 assert.equal(validateStrategies(candles(),{symbol:"NOTREAL",interval:"4h",
  costs:VALIDATION_COST_PRESETS.base,asOf:when(candles())}).status,"INVALID_SOURCE");
 assert.equal(run(candles(),{feeBps:-1,slippageBps:0,fundingBpsPer8h:0}).status,
  "INVALID_SOURCE");
});
test("V113 interface is lazy research only and cannot place orders",()=>{
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-v113-validation-panel.tsx",
   import.meta.url),"utf8");
 const entry=readFileSync(new URL("../src/components/charts/veto-charts-v112-trading-lab.tsx",
   import.meta.url),"utf8");
 assert.match(ui,/fetchCandles\(coin,interval,480/);
 assert.match(ui,/data-v113-validation-engine/);
 assert.match(ui,/RESEARCH ONLY/);
 assert.match(entry,/VetoChartsValidationPanel/);
 assert.match(ui,/Real Trading выключен/);
 assert.doesNotMatch(ui,/orderSend|sendOrder|createOrder|privateKey|apiSecret/);
});
