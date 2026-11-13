import test from "node:test";
import assert from "node:assert/strict";
import { analyzeAutoChart, closedAutoChartCandles } from "../src/domain/auto-chart-analysis.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import { buildChartIntelligence } from "../src/domain/chart-intelligence.ts";

const SPAN=3_600_000;
const BASE=1_780_000_000_000;
function candles(n=150,down=false) {
  return Array.from({length:n},(_,index)=>{
    const center=(down?200-index*.17:100+index*.17)+Math.sin(index*.6)*2.5;
    return {
      openTime:BASE+index*SPAN,
      closeTime:BASE+(index+1)*SPAN-1,
      open:center-.4,high:center+1.25,low:center-1.4,
      close:center+.3,volume:200+index,trades:40,
    };
  });
}
const observedAt=(n)=>BASE+n*SPAN+1500;
const approximately=(actual,expected,why)=>{
  assert.ok(Number.isFinite(actual)&&Number.isFinite(expected),why+" must be finite");
  assert.ok(Math.abs(actual-expected)<=1e-10*Math.max(1,Math.abs(expected)),
    why+": expected "+expected+" received "+actual);
};

test("Fibonacci ratios use two confirmed opposite pivots and independent retracement arithmetic",()=>{
 for(const falling of [false,true]){
  const observed=candles(150,falling);
  const result=analyzeAutoChart(observed,"1h",observedAt(150));
  assert.equal(result.status,"READY");
  assert.ok(result.swing,"Fibonacci requires an observed alternating swing");
  assert.deepEqual(result.fibonacci.map(f=>f.ratio),[.236,.382,.5,.618,.786]);
  const {startPrice,endPrice,startTime,endTime,confirmedAt}=result.swing;
  assert.ok(startTime<endTime,"Anchors must be chronological");
  assert.notEqual(startPrice,endPrice,"Zero-magnitude swing is not Fibonacci evidence");
  const start=observed.findIndex(c=>c.closeTime===startTime);
  const end=observed.findIndex(c=>c.closeTime===endTime);
  assert.ok(start>=0&&end>start);
  assert.equal(confirmedAt,observed[end+3].closeTime,"Right wing of 3 closed bars is required");
  for(const fib of result.fibonacci){
    const independently=startPrice*fib.ratio+endPrice*(1-fib.ratio);
    approximately(fib.price,independently,"Fibonacci "+fib.ratio);
    assert.ok(fib.price>=Math.min(startPrice,endPrice)&&fib.price<=Math.max(startPrice,endPrice));
  }
  const objects=buildChartIntelligence(
    result,analyzeChartStructure(result),"BTC","1h",result.lastCloseTime+1,
  );
  const fib=objects.filter(x=>x.kind==="fibonacci");
  assert.equal(fib.length,1);
  assert.equal(fib[0].confirmedAt,confirmedAt);
  assert.ok(fib[0].anchors.every(a=>a.confirmedAt<=fib[0].confirmedAt));
 }
});

test("unclosed future bars cannot alter a previously observed Fibonacci swing or market structure",()=>{
 const prefix=candles(150);
 const appended=candles(158);
 const at=observedAt(150);
 const before=analyzeAutoChart(prefix,"1h",at);
 const withFuture=analyzeAutoChart(appended,"1h",at);
 assert.deepEqual(withFuture.fibonacci,before.fibonacci);
 assert.deepEqual(withFuture.swing,before.swing);
 assert.deepEqual(withFuture.confirmedHighs,before.confirmedHighs);
 assert.deepEqual(withFuture.confirmedLows,before.confirmedLows);
 assert.deepEqual(analyzeChartStructure(withFuture).events,
   analyzeChartStructure(before).events);
 assert.equal(closedAutoChartCandles(appended,"1h",at).length,150);
 const nextBar=appended[150];
 const justBeforeClose=analyzeAutoChart(appended,"1h",nextBar.closeTime);
 assert.equal(justBeforeClose.rows.length,150,"inclusive end ms is NOT finality");
});

test("every observed object carries the actual price-source provenance; no venue fallback",()=>{
 const result=analyzeAutoChart(candles(),"1h",observedAt(150));
 const structure=analyzeChartStructure(result);
 const asOf=result.lastCloseTime+1;
 const hl=buildChartIntelligence(result,structure,"BTC","1h",asOf);
 const bn=buildChartIntelligence(result,structure,"BINANCE:USDM:BTCUSDT","1h",asOf,
   "Binance/klines");
 assert.ok(hl.length>0&&bn.length>0);
 assert.ok(hl.every(o=>o.source==="Hyperliquid/candleSnapshot"));
 assert.ok(bn.every(o=>o.source==="Binance/klines"));
 assert.deepEqual(hl.map(o=>o.kind),bn.map(o=>o.kind),
   "Technical geometry must not change merely because the provider label changes");
 assert.ok(bn.every(o=>o.symbol==="BINANCE:USDM:BTCUSDT"));
 assert.ok(bn.every(o=>o.confirmedAt<=asOf));
});

test("stale and insufficient candles never become verified Fibonacci objects",()=>{
 const source=candles();
 const stale=analyzeAutoChart(source,"1h",observedAt(150)+SPAN*6);
 assert.equal(stale.status,"STALE");
 assert.deepEqual(buildChartIntelligence(stale,analyzeChartStructure(stale),"BTC","1h",
   stale.lastCloseTime+1),[]);
 const insufficient=analyzeAutoChart(source.slice(0,25),"1h",observedAt(25));
 assert.equal(insufficient.status,"INSUFFICIENT");
 assert.equal(insufficient.fibonacci.length,0);
 assert.deepEqual(buildChartIntelligence(insufficient,analyzeChartStructure(insufficient),"BTC","1h",
   insufficient.lastCloseTime+1),[]);
});
