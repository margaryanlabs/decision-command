import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {readV61CandleContext} from "../src/domain/veto-charts-v61-candle-context.ts";

const SPAN=14_400_000,START=1_800_000_000_000;
const make=(index,patch={})=>{
  const openTime=START+index*SPAN;
  return {openTime,closeTime:openTime+SPAN-1,
    open:100,high:102,low:98,close:100,volume:10,trades:3,...patch};
};
const prior=Array.from({length:20},(_,i)=>make(i));
const selected=make(20,{high:108,low:98,open:100,close:105});
const source=()=>[...prior,selected];
test("V61 measures selected closed candle vs median of exactly twenty preceding bars",()=>{
  const c=readV61CandleContext(source(),selected.closeTime,"4h");
  assert.ok(c);
  assert.equal(c.history,20);
  assert.equal(c.medianRange,4);
  assert.equal(c.selectedRange,10);
  assert.equal(c.rangeRatio,2.5);
  assert.equal(c.rangeRegime,"EXPANDED");
  assert.equal(c.priorHigh,102);
  assert.equal(c.priorLow,98);
  assert.equal(c.closePosition,"ABOVE_PRIOR_HIGH");
  assert.equal(c.priorRangePositionPct,175);
});
test("V61 is strictly hindsight-free: future bars including huge spikes never affect the selected receipt",()=>{
  const base=readV61CandleContext(source(),selected.closeTime,"4h");
  const later=source().concat([make(21,{high:9_999,low:1,close:500,volume:9_000}),
    make(22,{high:9_999,low:1,close:500,volume:9_000})]);
  assert.deepEqual(readV61CandleContext(later,selected.closeTime,"4h"),base);
  assert.deepEqual(readV61CandleContext([...source(),make(21,{high:1_000,low:1})],
    selected.closeTime,"4h"),base);
});
test("V61 rejects insufficient prior history and gaps rather than extrapolate",()=>{
  assert.equal(readV61CandleContext(source().slice(1),selected.closeTime,"4h"),null);
  assert.equal(readV61CandleContext(source().filter((_,i)=>i!==12),selected.closeTime,"4h"),null);
  assert.equal(readV61CandleContext(source(),START+50*SPAN,"4h"),null);
  assert.equal(readV61CandleContext(source(),selected.closeTime,"1h"),null);
  assert.equal(readV61CandleContext([...prior.slice(0,19),make(19,{openTime:START+19*SPAN+1}),selected],
    selected.closeTime,"4h"),null);
});
test("V61 rejects invalid source prices and volumes before presenting measured context",()=>{
  assert.equal(readV61CandleContext([...prior.slice(0,19),make(19,{volume:-1}),selected],
    selected.closeTime,"4h"),null);
  assert.equal(readV61CandleContext([...prior,make(20,{high:99,close:105})],
    selected.closeTime,"4h"),null);
  assert.equal(readV61CandleContext([...prior,make(20,{close:0})],
    selected.closeTime,"4h"),null);
  assert.equal(readV61CandleContext([...prior,make(20,{volume:Infinity})],
    selected.closeTime,"4h"),null);
});
test("V61 handles zero-range prior observations without dividing by zero",()=>{
  const base=prior.map((b)=>({...b,high:100,low:100}));
  const candle=make(20,{high:100,low:100});
  const c=readV61CandleContext([...base,candle],candle.closeTime,"4h");
  assert.ok(c);
  assert.equal(c.medianRange,0);
  assert.equal(c.rangeRatio,null);
  assert.equal(c.rangeRegime,"UNAVAILABLE");
  assert.equal(c.priorRangePositionPct,null);
  assert.equal(c.closePosition,"WITHIN_PRIOR_RANGE");
});
test("V61 correctly distinguishes compressed range and a close below previous lows",()=>{
  const short=make(20,{open:98,high:99,low:96,close:97});
  const c=readV61CandleContext([...prior,short],short.closeTime,"4h");
  assert.ok(c);
  assert.equal(c.rangeRatio,.75);
  assert.equal(c.rangeRegime,"TYPICAL");
  assert.equal(c.closePosition,"BELOW_PRIOR_LOW");
  const tighter=make(20,{open:97.7,high:98.2,low:96.2,close:97});
  const d=readV61CandleContext([...prior,tighter],tighter.closeTime,"4h");
  assert.equal(d?.rangeRegime,"COMPRESSED");
});
test("V61 UI is inside existing opt-in Candle X-Ray and NEVER on chart SVG",()=>{
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 const view=readFileSync(new URL("../src/components/charts/veto-charts-v61-candle-context.tsx",import.meta.url),"utf8");
 const styles=readFileSync(new URL("../src/components/charts/veto-charts-v61-candle-context.css",import.meta.url),"utf8");
 assert.match(canvas,/candleDetailsOpen && !inspectionBlocked && \(/);
 assert.match(canvas,/aria-expanded=\{candleDetailsOpen&&!inspectionBlocked\}/);
 assert.match(canvas,/useEffect\(\(\)=>\{if\(inspectionBlocked\)setCandleDetailsOpen\(false\);\},\[inspectionBlocked\]\)/);
 assert.match(canvas,/readV61CandleContext\(result\.rows,candle\.closeTime,interval\)/);
 assert.match(canvas,/data-v20-candle-inspector/);
 assert.match(canvas,/<VetoChartsV61CandleContext data=\{moveContext\} ru=\{ru\} replaying=\{replaying\}/);
 assert.match(canvas,/candle && result\.status==="READY"\s*\? readV61CandleContext/);
 assert.match(view,/data-v61-context-state/);
 assert.match(view,/data-v61-context-close-time/);
 assert.match(view,/20 предшествующих/);
 assert.match(styles,/\.v61-context/);
 assert.doesNotMatch(view,/placeOrder|submitOrder|buySignal|sellSignal|executeTrade|forecast/);
});
