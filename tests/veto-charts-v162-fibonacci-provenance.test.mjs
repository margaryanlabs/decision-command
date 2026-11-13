import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeAutoChart, closedAutoChartCandles } from "../src/domain/auto-chart-analysis.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import { buildChartIntelligence, visibleChartObjects } from "../src/domain/chart-intelligence.ts";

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
 const pro=visibleChartObjects(bn,"forensic",
   ["levels","structure","trendlines","fibonacci","pivots"],null);
 assert.equal(pro.length,bn.length,
   "Forensic must display all exchange-backed observed layers, even on Binance");
 assert.ok(pro.some(o=>o.kind==="fibonacci"),
   "Research-only Binance must not silently suppress actual Fibonacci observations");
 const smart=visibleChartObjects(bn,"intelligence",
   ["levels","structure","trendlines","fibonacci","pivots"],null);
 assert.ok(smart.length>0,"Smart should show observed technical structures");
 assert.deepEqual(visibleChartObjects(bn,"clean",
   ["levels","structure","fibonacci"],null),[],
   "Clean stays deliberately candle-only");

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

test("recorded Hyperliquid BTC 4h fixture: Fibonacci and BOS are invariant across historical as-of checkpoints",()=>{
 const raw=JSON.parse(readFileSync(
   new URL("./fixtures/charts-hyperliquid-btc-4h.json",import.meta.url),"utf8"));
 const recorded=raw.map((c)=>({
   openTime:c.t,closeTime:c.T,open:Number(c.o),high:Number(c.h),
   low:Number(c.l),close:Number(c.c),volume:Number(c.v),trades:c.n,
 }));
 assert.ok(recorded.length>=200,"Recorded candles need a meaningful history");
 let fibCheckpoints=0;
 for(let cut=89;cut<recorded.length-1;cut+=11){
   const now=recorded[cut].closeTime+1;
   const prefix=recorded.slice(0,cut+1);
   const observed=analyzeAutoChart(prefix,"4h",now);
   const futureHeldBack=analyzeAutoChart(recorded,"4h",now);
   assert.equal(observed.status,"READY","Snapshot must contain fresh recorded closed candles");
   assert.deepEqual(futureHeldBack.swing,observed.swing,
     "Later candles must not revise previously confirmed Fibonacci anchors");
   assert.deepEqual(futureHeldBack.fibonacci,observed.fibonacci,
     "Future candles must never leak into as-of retracements");
   const s1=analyzeChartStructure(observed),s2=analyzeChartStructure(futureHeldBack);
   assert.deepEqual(s2.events,s1.events,
     "BOS and shift candidates cannot observe later closed bars");
   if(observed.swing){
     fibCheckpoints++;
     assert.ok(observed.swing.confirmedAt<=now);
     for(const f of observed.fibonacci){
       approximately(f.price,
         observed.swing.startPrice*f.ratio+observed.swing.endPrice*(1-f.ratio),
         "Recorded BTC Fibonacci "+f.ratio);
     }
   }
   const objects=buildChartIntelligence(observed,s1,"BTC","4h",now);
   assert.ok(objects.every(o=>o.confirmedAt<=now&&o.source==="Hyperliquid/candleSnapshot"));
 }
 assert.ok(fibCheckpoints>=4,"Recorded BTC should provide multiple independent swing checkpoints");
});
