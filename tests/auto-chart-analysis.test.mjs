import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import { analyzeAutoChart, closedAutoChartCandles } from "../src/domain/auto-chart-analysis.ts";

// Deterministic exchange-like candles, never generated inside production logic.
const SPAN = 3_600_000;
const BASE = 1_780_000_000_000;
function series(n = 150) {
  return Array.from({ length: n }, (_, i) => {
    const base = 100 + i * .17 + Math.sin(i * .6) * 2.5;
    return {
      openTime: BASE + i * SPAN,
      closeTime: BASE + (i + 1) * SPAN - 1,
      open: base - .4, high: base + 1.25, low: base - 1.4,
      close: base + .3, volume: 200 + i, trades: 40,
    };
  });
}
const now = BASE + 150 * SPAN + 1500;


test("inclusive exchange candle end must not be counted as closed until T plus 1ms", () => {
  const source = series(60);
  const closeT = source.at(-1).closeTime;
  const exactlyAtT = closedAutoChartCandles(source, "1h", closeT);
  assert.equal(exactlyAtT.length, 59,
    "T is the inclusive final millisecond, not proof the candle is closed");
  assert.ok(exactlyAtT.every((bar) => bar.closeTime < closeT),
    "no analyzer candle may have an as-of time later than its source receipt");
  assert.equal(analyzeAutoChart(source, "1h", closeT).status, "INSUFFICIENT",
    "premature 60th bar must not manufacture a READY analysis");

  const immediatelyAfter = closedAutoChartCandles(source, "1h", closeT + 1);
  assert.equal(immediatelyAfter.length, 60);
  const ready = analyzeAutoChart(source, "1h", closeT + 1);
  assert.equal(ready.status, "READY",
    "closed 60th candle becomes available one millisecond after inclusive end");
  assert.equal(ready.lastCloseTime, closeT);
});

test("rejects an incomplete current bar, malformed prices and future candles", () => {
  const rows = series();
  const future = { ...rows.at(-1), openTime: now + SPAN, closeTime: now + 2 * SPAN };
  const malformed = { ...rows[0], openTime: BASE - SPAN, closeTime: BASE - 1, low: 1000 };
  const accepted = closedAutoChartCandles([...rows, future, malformed], "1h", now);
  assert.equal(accepted.length, 150);
  assert.equal(accepted.at(-1).close, rows.at(-1).close);
});

test("normalizes out-of-order duplicate bars and preserves only the latest contiguous segment", () => {
  const rows = series();
  const gap = [...rows.slice(0, 100), ...rows.slice(112)];
  const accepted = closedAutoChartCandles(gap.toReversed(), "1h", now);
  assert.equal(accepted.length, 38);
  assert.equal(analyzeAutoChart(gap, "1h", now).status, "INSUFFICIENT");
});

test("closed-candle engine supplies observed only math and bounded support/resistance", () => {
  const result = analyzeAutoChart(series(), "1h", now);
  assert.equal(result.status, "READY");
  assert.equal(result.rows.length, 150);
  assert.ok(result.atr14 > 0);
  assert.ok(result.rsi14 >= 0 && result.rsi14 <= 100);
  assert.equal(result.ema20.filter((v) => v !== null).length, 131);
  assert.equal(result.ema50.filter((v) => v !== null).length, 101);
  assert.equal(result.fibonacci.length, 5);
  assert.ok(result.supports.every((v) => v.price < result.latestPrice));
  assert.ok(result.resistances.every((v) => v.price > result.latestPrice));
  assert.ok(result.confirmedHighs.every((p) => p.index <= 146));
});

test("stale data never becomes an authorized current scenario", () => {
  const result = analyzeAutoChart(series(), "1h", now + 5 * SPAN);
  assert.equal(result.status, "STALE");
});


test("last-bar return must not inherit a 20-bar regime change",()=>{
  const rows=series();
  const last=rows.at(-1);
  rows[rows.length-1]={...last,
    open:66_755.91, high:67_460.01, low:66_456,
    close:67_165.42, volume:3_414.10571};
  const result=analyzeAutoChart(rows,"1h",now);
  assert.equal(result.status,"READY");
  const expected=(67_165.42/66_755.91-1)*100;
  assert.ok(Math.abs(result.closeToOpenPct-expected)<1e-10);
  assert.ok(Math.abs(result.closeToOpenPct-0.6134)<0.001,
    "Actual bar return is approximately +0.6134%, not the 20-bar trend");
  assert.ok(Math.abs(result.regimeReturn20BarsPct-result.closeToOpenPct)>1,
    "Regime return must retain its own separate 20-bar window");
  assert.equal(result.lastChangePct,result.regimeReturn20BarsPct,
    "Legacy internal regime return remains stable for previous engine consumers");
  assert.ok(Number.isFinite(result.closeToPrevClosePct));
  assert.notEqual(result.closeToPrevClosePct,result.closeToOpenPct);
});

test("bar, previous close and 20-bar returns fail closed on insufficient history",()=>{
  const result=analyzeAutoChart(series(20),"1h",BASE+20*SPAN+1);
  assert.equal(result.status,"INSUFFICIENT");
  for(const key of ["closeToOpenPct","closeToPrevClosePct","regimeReturn20BarsPct"])
    assert.equal(result[key],null,key);
});


test("bar return, previous close and 20-bar regime stay distinct across all timeframes",()=>{
  const intervals={ "5m":300_000, "15m":900_000, "1h":3_600_000,
    "4h":14_400_000, "1d":86_400_000 };
  for(const [tf,span] of Object.entries(intervals)){
    const start=Math.floor(1_790_000_000_000/span)*span;
    const rows=Array.from({length:90},(_,index)=>{
      const open=100+index*.04;
      return {
        openTime:start+index*span,closeTime:start+(index+1)*span-1,
        open,high:open+.8,low:open-.6,close:open+.2,
        volume:100+index,trades:30,
      };
    });
    const last=rows[89];
    rows[89]={...last,open:104.0,high:106,low:103.4,close:105.0};
    const now=start+90*span+3_000;
    const result=analyzeAutoChart(rows,tf,now);
    assert.equal(result.status,"READY",tf);
    assert.ok(Math.abs(result.closeToOpenPct-(105/104-1)*100)<1e-9,
      tf+" last candle open→close");
    assert.ok(Math.abs(result.closeToPrevClosePct-
      (105/rows[88].close-1)*100)<1e-9,tf+" previous close→close");
    assert.ok(Math.abs(result.regimeReturn20BarsPct-
      (105/rows[69].close-1)*100)<1e-9,tf+" 20 bars");
    const forming={openTime:now-3000,closeTime:now-3000+span-1,
      open:1,high:2,low:1,close:2,volume:100,trades:3};
    const still=result.rows.at(-1);
    const withoutOpen=analyzeAutoChart([...rows,forming],tf,now);
    assert.equal(withoutOpen.lastCloseTime,still.closeTime,
      tf+" must exclude forming candle");
    assert.equal(withoutOpen.closeToOpenPct,result.closeToOpenPct,tf);
  }
});

test("chart percentages are labelled with explicit time windows",()=>{

  const terminal=readFileSync(new URL("../src/components/charts/veto-terminal-v18.tsx",import.meta.url),"utf8");
  const nowEngine=readFileSync(new URL("../src/domain/veto-charts-now.ts",import.meta.url),"utf8");
  const shell=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
  assert.match(terminal,/const change = receipt\.state/);
  assert.match(terminal,/result\.closeToOpenPct/);
  assert.match(terminal,/bar open → close/);
  assert.match(terminal,/data-v172-close-change/);
  assert.match(terminal,/data-v172-regime-change/);
  assert.doesNotMatch(terminal,/за закрытую свечу/);
  assert.match(nowEngine,/changePct: ready && valid\(result\.closeToOpenPct\)/);
  assert.match(shell,/\? \(ru \? " · свеча " : " · bar "\)/);
});

test("provider-native fixed analysis reuses canonical math and preserves legacy interval contracts",async()=>{
  const {analyzeNativeFixedChart,closedNativeFixedCandles,analyzeAutoChart,AUTO_CHART_INTERVALS}=await import("../src/domain/auto-chart-analysis.ts");
  const {nativeCandleSpan}=await import("../src/domain/chart-native-intervals.ts");
  assert.deepEqual(Object.keys(AUTO_CHART_INTERVALS),["5m","15m","1h","4h","1d"]);
  for(const interval of ["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d"]){
    const span=nativeCandleSpan("hyperliquid",interval);
    const now=Math.floor(Date.UTC(2026,10,26)/span)*span;
    const bars=Array.from({length:100},(_,i)=>{
      const openTime=now-(100-i)*span;
      const close=100+i*.1+Math.sin(i/3);
      return {openTime,closeTime:openTime+span-1,open:close-.1,high:close+.5,low:close-.5,close,volume:10+i,trades:20};
    });
    const full=analyzeNativeFixedChart(bars,"hyperliquid",interval,now);
    assert.equal(full.status,"READY",interval);
    assert.equal(full.rows.length,100);
    assert.equal(full.lastCloseTime,now-1);
    assert.equal(full.ema20.length,100);
    assert.ok(Number.isFinite(full.rsi14));
    if(Object.hasOwn(AUTO_CHART_INTERVALS,interval))assert.deepEqual(full,analyzeAutoChart(bars,interval,now));
    const forming={...bars.at(-1),openTime:now,closeTime:now+span-1};
    assert.deepEqual(analyzeNativeFixedChart([...bars,forming],"hyperliquid",interval,now),full);
    assert.deepEqual(closedNativeFixedCandles([...bars,forming],"hyperliquid",interval,now),full.rows);
    assert.deepEqual(closedNativeFixedCandles(bars,"hyperliquid",interval,bars.at(-1).closeTime),bars.slice(0,-1));
    assert.deepEqual(closedNativeFixedCandles([...bars,{...bars.at(-1),close:bars.at(-1).close+.01}],"hyperliquid",interval,now),[]);
    assert.deepEqual(closedNativeFixedCandles([...bars,{...forming,closeTime:forming.closeTime+1}],"hyperliquid",interval,now),[]);
    assert.deepEqual(closedNativeFixedCandles(bars,"hyperliquid",interval,NaN),[]);
    assert.equal(analyzeNativeFixedChart(bars.filter((_,i)=>i!==80),"hyperliquid",interval,now).status,"INSUFFICIENT");
    assert.equal(analyzeNativeFixedChart([...bars,{...bars.at(-1),close:bars.at(-1).close+.01}],"hyperliquid",interval,now).status,"INSUFFICIENT");
    assert.equal(analyzeNativeFixedChart([...bars,{...forming,openTime:now+1,closeTime:now+span}],"hyperliquid",interval,now).status,"INSUFFICIENT");
    assert.equal(analyzeNativeFixedChart(bars,"hyperliquid",interval,now+3*span+90001).status,"STALE");
  }
  assert.equal(analyzeNativeFixedChart([],"hyperliquid","6h",Date.now()).status,"INSUFFICIENT");
  assert.equal(analyzeNativeFixedChart([],"binance-spot","1M",Date.now()).status,"INSUFFICIENT");
});


test("nonrepresentable analytics must not publish READY evidence",async()=>{
 const {analyzeNativeFixedChart}=await import("../src/domain/auto-chart-analysis.ts");
 const end=Math.floor(now/SPAN)*SPAN;
 const candles=Array.from({length:90},(_,i)=>({openTime:end-(90-i)*SPAN,closeTime:end-(89-i)*SPAN-1,open:1e308,high:1e308,low:1e308,close:1e308,volume:1,trades:1}));
 const extreme=analyzeNativeFixedChart(candles,"hyperliquid","1h",end);
 // Constant extreme prices have finite, representable means and zero range.
 assert.equal(extreme.status,"READY");
 assert.equal(extreme.rows.length,90);
 assert.equal(extreme.direction,"RANGE");
 assert.equal(extreme.atr14,0);
 assert.equal(extreme.ema20.at(-1),1e308);
 assert.deepEqual(extreme.supports,[]);
 assert.deepEqual(extreme.fibonacci,[]);
 const ordinary=candles.map(c=>({...c,open:100,high:100,low:100,close:100}));
 const normal=analyzeNativeFixedChart(ordinary,"hyperliquid","1h",end);
 assert.equal(normal.status,"READY");
 assert.equal(normal.direction,"RANGE");
 assert.equal(normal.atr14,0);
 assert.equal(normal.rsi14,50);
 const alternating=candles.map((c,i)=>({...c,open:i%2?1e307:1,close:i%2?1e307:1,high:i%2?1e307:1,low:i%2?1e307:1}));
 assert.equal(analyzeNativeFixedChart(alternating,"hyperliquid","1h",end).status,"INSUFFICIENT");
});

test("AutoAnalysis ATR and RSI equal the displayed Wilder studies on the admitted closed slice",async()=>{
 const {calculateChartStudy}=await import("../src/domain/chart-studies.ts");
 const {analyzeNativeFixedChart}=await import("../src/domain/auto-chart-analysis.ts");
 const end=Math.floor(now/SPAN)*SPAN;
 const rows=Array.from({length:100},(_,i)=>{
  const openTime=end-(100-i)*SPAN, close=100+Math.sin(i/3)*5+i*.2;
  const range=i<60?8:1;
  return {openTime,closeTime:openTime+SPAN-1,open:close,high:close+range,low:close-range,close,volume:10,trades:2};
 });
 const reference=(values,period)=>{
  let value=values.slice(0,period).reduce((a,b)=>a+b,0)/period;
  for(const next of values.slice(period))value=(value*(period-1)+next)/period;
  return value;
 };
 const truth=bars=>{
  const changes=bars.slice(1).map((b,i)=>b.close-bars[i].close);
  const ranges=bars.slice(1).map((b,i)=>Math.max(b.high-b.low,Math.abs(b.high-bars[i].close),Math.abs(b.low-bars[i].close)));
  const gain=reference(changes.map(x=>Math.max(0,x)),14),loss=reference(changes.map(x=>Math.max(0,-x)),14);
  return {atr:reference(ranges,14),rsi:loss===0?(gain===0?50:100):100-100/(1+gain/loss)};
 };
 for(const n of [60,61,80,99,100]){
  const bars=rows.slice(0,n),cutoff=bars.at(-1).closeTime+1;
  const result=analyzeNativeFixedChart(bars,"hyperliquid","1h",cutoff);
  assert.equal(result.status,"READY");
  const expected=truth(bars);
  assert.ok(Math.abs(result.atr14-expected.atr)<1e-10);
  assert.ok(Math.abs(result.rsi14-expected.rsi)<1e-10);
  assert.equal(result.atr14,calculateChartStudy(bars,SPAN,{id:"atr",period:14})[0].at(-1));
  assert.equal(result.rsi14,calculateChartStudy(bars,SPAN,{id:"rsi",period:14})[0].at(-1));
  const forming={...bars.at(-1),openTime:cutoff,closeTime:cutoff+SPAN-1,high:1000};
  assert.deepEqual(analyzeNativeFixedChart([...bars,forming],"hyperliquid","1h",cutoff),result);
 }
 const final=analyzeNativeFixedChart(rows,"hyperliquid","1h",end);
 const simple=rows.slice(-14).reduce((sum,b,i)=>sum+Math.max(b.high-b.low,Math.abs(b.high-rows[85+i].close),Math.abs(b.low-rows[85+i].close)),0)/14;
 assert.ok(Math.abs(final.atr14-simple)>0.1,"fixture distinguishes Wilder smoothing from a rolling SMA");
 const gapped=rows.filter((_,i)=>i!==20);
 const suffix=rows.slice(21);
 const actual=analyzeNativeFixedChart(gapped,"hyperliquid","1h",end);
 assert.equal(actual.status,"READY");
 assert.deepEqual(actual.rows,suffix);
 assert.ok(Math.abs(actual.atr14-truth(suffix).atr)<1e-10);
 assert.ok(Math.abs(actual.rsi14-truth(suffix).rsi)<1e-10);
});

test("Wilder ATR, RSI and directional index remain finite without crossing candle gaps",async()=>{
 const {calculateChartStudy}=await import("../src/domain/chart-studies.ts");
 const huge=series(32).map(bar=>({...bar,open:9e307,close:9e307,high:1.4e308,low:4e307}));
 const atr=calculateChartStudy(huge,SPAN,{id:"atr",period:14})[0];
 assert.ok(atr.slice(0,14).every(x=>x===null));
 assert.ok(atr.slice(14).every(x=>Number.isFinite(x)&&Math.abs(x/1e308-1)<1e-12));
 const trend=series(32).map((bar,i)=>{
  const c=5e307+i*3e306;
  return {...bar,open:c,close:c,high:c+5e306,low:c-5e306};
 });
 const [adx,plus,minus]=calculateChartStudy(trend,SPAN,{id:"adx",period:14});
 assert.ok(Math.abs(plus.at(-1)-30)<1e-10);
 assert.equal(minus.at(-1),0);
 assert.ok(Math.abs(adx.at(-1)-100)<1e-10);
 const alternating=series(32).map((bar,i)=>{
  const c=i%2?1.1e308:1e307;
  return {...bar,open:c,close:c,high:c,low:c};
 });
 const rsi=calculateChartStudy(alternating,SPAN,{id:"rsi",period:14})[0];
 assert.ok(rsi.slice(14).every(x=>Number.isFinite(x)&&x>=0&&x<=100));
 const gap=[...huge.slice(0,16),...huge.slice(17)];
 const reset=calculateChartStudy(gap,SPAN,{id:"atr",period:14})[0];
 assert.ok(reset.slice(16,30).every(x=>x===null));
 assert.ok(Math.abs(reset.at(-1)/1e308-1)<1e-12);
});

test("Volatility evidence uses two disjoint settled return windows and explicit regime policy",async()=>{
 const {measureAutoChartVolatility}=await import("../src/domain/auto-chart-analysis.ts");
 function fixture(a,b){
  let close=100;
  return series(61).map((bar,i)=>{
   if(i)close*=Math.exp((i<=40?a:b)*(i%2?1:-1));
   return {...bar,open:close,close,high:close,low:close};
  });
 }
 for(const [a,b,regime] of [[.01,.02,"EXPANDING"],[.02,.01,"COMPRESSING"],[.01,.01,"STABLE"],[0,0,"FLAT"],[0,.01,"FROM_FLAT"]]){
  const rows=fixture(a,b),cutoff=rows.at(-1).closeTime+1;
  const result=analyzeAutoChart(rows,"1h",cutoff);
  assert.equal(result.status,"READY");
  const v=result.volatility;
  assert.equal(v.regime,regime);
  assert.equal(v.windowBars,20);
  assert.equal(v.intervalMs,SPAN);
  assert.equal(v.lastCloseTime,cutoff-1);
  assert.ok(Math.abs(v.realized20Pct-100*Math.sqrt(20)*b)<1e-10);
  assert.ok(Math.abs(v.previousRealized20Pct-100*Math.sqrt(20)*a)<1e-10);
  assert.ok(Math.abs(v.normalizedAtr14Pct-100*result.atr14/result.latestPrice)<1e-10);
  assert.equal(v.ratio===null,a===0);
  assert.equal(analyzeAutoChart(rows,"1h",cutoff+3*SPAN).volatility,null);
  assert.equal(measureAutoChartVolatility(rows,SPAN,cutoff-1,2),null);
  assert.equal(measureAutoChartVolatility(rows.slice(-40),SPAN,cutoff,2),null);
  assert.equal(measureAutoChartVolatility(rows.filter((_,i)=>i!==40),SPAN,cutoff,2),null);
 }
});

test("Closed volume activity uses prior 20 bars, never its own baseline or a forming bar",async()=>{
 const {measureAutoChartVolumeActivity}=await import("../src/domain/auto-chart-analysis.ts");
 for(const [a,b,activity,ratio] of [[100,200,"ELEVATED",2],[100,50,"LOW",.5],[100,100,"TYPICAL",1],[100,0,"NO_ACTIVITY",0],[0,0,"NO_ACTIVITY",null],[0,100,"FROM_ZERO",null],[1e308,1e308,"TYPICAL",1]]){
  const rows=series(61).map((bar,i)=>({...bar,volume:i===60?b:a}));
  const cutoff=rows.at(-1).closeTime+1;
  const result=analyzeAutoChart(rows,"1h",cutoff);
  assert.equal(result.status,"READY");
  const v=result.volumeActivity;
  assert.equal(v.activity,activity);
  assert.equal(v.relativeVolume,ratio);
  assert.equal(v.priorMeanBaseVolume,a);
  assert.equal(v.lastBaseVolume,b);
  assert.equal(v.lastCloseTime,cutoff-1);
  assert.equal(v.intervalMs,SPAN);
  assert.equal(v.baselineBars,20);
  assert.equal(analyzeAutoChart(rows,"1h",cutoff+3*SPAN).volumeActivity,null);
  assert.equal(measureAutoChartVolumeActivity(rows,SPAN,cutoff-1),null);
  assert.equal(measureAutoChartVolumeActivity(rows.slice(-20),SPAN,cutoff),null);
  assert.equal(measureAutoChartVolumeActivity(rows.filter((_,i)=>i!==50),SPAN,cutoff),null);
  assert.equal(measureAutoChartVolumeActivity(rows.map((r,i)=>i===50?{...r,volume:NaN}:r),SPAN,cutoff),null);
  assert.equal(measureAutoChartVolumeActivity(rows.map((r,i)=>i===50?{...r,volume:-1}:r),SPAN,cutoff),null);
 }
});

test("Price versus signed volume uses the same twenty settled returns and never claims aggressor flow",async()=>{
 const {measureAutoChartPriceVolume}=await import("../src/domain/auto-chart-analysis.ts");
 function fixture(mode,vol){
  let close=100;
  return series(61).map((bar,i)=>{
   if(i)close+=mode==="flat"?0:mode==="down"?-1:i%2?2:-1;
   return {...bar,open:close,high:close,low:close,close,volume:mode==="opposed"?(i%2?vol:vol*8):vol};
  });
 }
 for(const [mode,vol,state] of [["up",1,"NEUTRAL"],["down",1,"ALIGNED"],["opposed",1,"OPPOSED"],["flat",1,"NEUTRAL"],["up",0,"NO_VOLUME"],["opposed",1e307,"OPPOSED"]]){
  const rows=fixture(mode,vol),cutoff=rows.at(-1).closeTime+1;
  const result=analyzeAutoChart(rows,"1h",cutoff),v=result.priceVolume;
  assert.equal(result.status,"READY");
  assert.equal(v.state,state);
  assert.equal(v.windowBars,20);
  assert.equal(v.intervalMs,SPAN);
  assert.equal(v.lastCloseTime,cutoff-1);
  assert.ok(v.signedVolumeShare===null||Math.abs(v.signedVolumeShare)<=1);
  assert.ok(Math.abs(v.priceChangePct-(rows.at(-1).close-rows.at(-21).close)/rows.at(-21).close*100)<1e-10);
  assert.deepEqual(v,measureAutoChartPriceVolume(rows,SPAN,cutoff));
  assert.equal(analyzeAutoChart(rows,"1h",cutoff+3*SPAN).priceVolume,null);
  assert.equal(measureAutoChartPriceVolume(rows,SPAN,cutoff-1),null);
  assert.equal(measureAutoChartPriceVolume(rows.slice(-20),SPAN,cutoff),null);
  assert.equal(measureAutoChartPriceVolume(rows.filter((_,i)=>i!==50),SPAN,cutoff),null);
  assert.equal(measureAutoChartPriceVolume(rows.map((r,i)=>i===50?{...r,volume:-1}:r),SPAN,cutoff),null);
 }
});

test("Volume-weighted studies avoid intermediate overflow and preserve gap and anchor semantics",async()=>{
 const {calculateChartStudy}=await import("../src/domain/chart-studies.ts");
 const rows=series(6).map((bar,i)=>({...bar,open:100+i,high:100+i,low:100+i,close:100+i,volume:i%2?1e308:5e307}));
 const calc=(id,period=3,bars=rows,anchor=null)=>calculateChartStudy(bars,SPAN,{id,period},anchor)[0];
 const approx=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a/b-1)<1e-12);
 approx(calc("volume-ma")[2],(2/3)*1e308);
 approx(calc("vwma")[2],101);
 approx(calc("anchored-vwap",1,rows,rows[0].closeTime)[2],101);
 const ordinary=rows.map((b,i)=>({...b,volume:i+1}));
 approx(calc("vwma",3,ordinary)[2],608/6);
 approx(calc("anchored-vwap",1,ordinary,ordinary[0].closeTime)[2],608/6);
 const huge=rows.map(b=>({...b,open:1e308,high:1e308,low:1e308,close:1e308}));
 approx(calc("vwma",3,huge)[2],1e308);
 approx(calc("anchored-vwap",1,huge,huge[0].closeTime)[5],1e308);
 approx(calc("donchian",3,huge)[2],1e308);
 const zero=ordinary.map(b=>({...b,volume:0}));
 assert.ok(calc("vwma",3,zero).every(v=>v===null));
 assert.ok(calc("anchored-vwap",1,zero,zero[0].closeTime).every(v=>v===null));
 const gap=rows.filter((_,i)=>i!==2);
 assert.equal(calc("volume-ma",3,gap)[2],null);
 assert.equal(calc("vwma",3,gap)[3],null);
 assert.ok(calc("anchored-vwap",1,gap,gap[0].closeTime).slice(2).every(v=>v===null));
 const invalid=rows.map((b,i)=>i===2?{...b,volume:-1}:b);
 assert.equal(calc("volume-ma",3,invalid)[4],null);
 approx(calc("volume-ma",3,invalid)[5],(5/6)*1e308);
 assert.equal(calc("vwma",3,invalid)[4],null);
 assert.ok(calc("anchored-vwap",1,invalid,invalid[0].closeTime).slice(2).every(v=>v===null));
 const utc=Date.UTC(2026,0,1);
 const day=rows.map((b,i)=>({...b,openTime:utc+i*SPAN,closeTime:utc+(i+1)*SPAN-1}));
 approx(calc("vwap",1,day)[2],101);
 assert.ok(calc("vwap",1,day.slice(1)).every(v=>v===null));
});

test("Price studies retain textbook means, finite large prices and warm-up after gaps",async()=>{
 const {calculateChartStudy}=await import("../src/domain/chart-studies.ts");
 const rows=series(60).map((b,i)=>({...b,open:100+i,high:100+i,low:100+i,close:100+i}));
 const calc=(id,period=3,bars=rows)=>calculateChartStudy(bars,SPAN,{id,period});
 const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-12*Math.max(1,Math.abs(b)));
 near(calc("sma")[0][2],101);
 near(calc("ema")[0][3],102);
 near(calc("wma")[0][2],608/6);
 const [m,u,l]=calc("bollinger");
 near(m[2],101);near(u[2],101+2*Math.sqrt(2/3));near(l[2],101-2*Math.sqrt(2/3));
 const [line,signal,hist]=calc("macd",9);
 near(line.at(-1),7);near(signal.at(-1),7);near(hist.at(-1),0);
 const flat=rows.map(b=>({...b,open:1e308,high:1e308,low:1e308,close:1e308}));
 for(const id of ["sma","ema","wma","bollinger","supertrend"]){
  const values=calc(id,3,flat);
  for(const series of values)near(series.at(-1),1e308);
 }
 for(const series of calc("macd",9,flat))near(series.at(-1),0);
 const wide=rows.map((b,i)=>({...b,open:i%2?3e200:1e200,high:i%2?3e200:1e200,low:i%2?3e200:1e200,close:i%2?3e200:1e200}));
 const band=calc("bollinger",2,wide);
 near(band[0][1],2e200);near(band[1][1],4e200);near(band[2][1],0);
 const gap=rows.filter((_,i)=>i!==10);
 for(const id of ["sma","ema","wma","bollinger"]){
  assert.equal(calc(id,3,gap)[0][10],null);assert.equal(calc(id,3,gap)[0][11],null);
 }
 const bad=rows.map((b,i)=>i===10?{...b,close:Infinity}:b);
 assert.equal(calc("ema",3,bad)[0][10],null);
 assert.equal(calc("ema",3,bad)[0][12],null);
 near(calc("ema",3,bad)[0][13],112);
});

test("AutoAnalysis clusters extreme but representable pivot prices without sum overflow",async()=>{
 const {analyzeNativeFixedChart}=await import("../src/domain/auto-chart-analysis.ts");
 const end=Date.UTC(2026,11,4,12),span=3600000;
 const rows=Array.from({length:90},(_,i)=>({openTime:end-(90-i)*span,closeTime:end-(89-i)*span-1,
  open:7e307,close:7e307,high:i%8===3?8e307:7.1e307,low:i%8===7?6e307:6.9e307,volume:1,trades:1}));
 const result=analyzeNativeFixedChart(rows,"hyperliquid","1h",end);
 assert.equal(result.status,"READY");
 assert.ok(result.supports.some(x=>x.price===6e307&&x.touches>2));
 assert.ok(result.resistances.some(x=>x.price===8e307&&x.touches>2));
 assert.ok(result.fibonacci.every(x=>Number.isFinite(x.price)));
});
