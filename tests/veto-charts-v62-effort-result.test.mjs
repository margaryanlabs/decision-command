import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {readV62EffortResult} from "../src/domain/veto-charts-v62-effort-result.ts";

const SPAN=14_400_000,START=1_800_000_000_000;
const bar=(index,patch={})=>{
 const t=START+index*SPAN;
 return {openTime:t,closeTime:t+SPAN-1,
   open:100,high:102,low:98,close:100,volume:10,trades:5,...patch};
};
const before=Array.from({length:20},(_,i)=>bar(i));
const selected=(patch={})=>bar(20,patch);
const view=(patch={},past=before)=>[...past,selected(patch)];
const get=(patch={},past=before)=>readV62EffortResult(
 view(patch,past),selected().closeTime,"4h");
test("V62 matches high volume and expanded range from 20 prior contiguous OHLCV bars",()=>{
 const s=get({high:108,close:107,volume:25});
 assert.ok(s);
 assert.equal(s.history,20);
 assert.equal(s.priorMeanVolume,10);
 assert.equal(s.selectedVolume,25);
 assert.equal(s.volumeRatio,2.5);
 assert.equal(s.rangeRatio,2.5);
 assert.equal(s.volumeRegime,"HIGH");
 assert.equal(s.rangeRegime,"EXPANDED");
 assert.equal(s.observedPair,"HIGH_EXPANDED");
});
test("V62 shows high volume with compressed price range descriptively, never absorption claim",()=>{
 const x=get({open:100,high:101,low:99,close:100.2,volume:30});
 assert.equal(x?.volumeRatio,3);
 assert.equal(x?.rangeRatio,.5);
 assert.equal(x?.observedPair,"HIGH_COMPRESSED");
});
test("V62 withholds comparison if source has gaps, malformed bars, wrong interval or insufficient baseline",()=>{
 assert.equal(readV62EffortResult(before.slice(1).concat(selected()),
  selected().closeTime,"4h"),null);
 assert.equal(readV62EffortResult(view().filter((_,i)=>i!==12),
  selected().closeTime,"4h"),null);
 assert.equal(readV62EffortResult(view(),selected().closeTime,"1h"),null);
 assert.equal(get({},before.map(b=>({...b,volume:0}))),null);
 assert.equal(get({},before.map(b=>({...b,high:100,low:100}))),null);
 assert.equal(get({volume:Infinity}),null);
 assert.equal(get({close:0}),null);
 assert.equal(get({high:90}),null);
});
test("V62 is strictly no-lookahead even when following bars have extreme volume or range",()=>{
 const base=get({high:108,close:107,volume:25});
 const append=view({high:108,close:107,volume:25})
   .concat([bar(21,{high:10_000,low:1,volume:1_000_000}),
     bar(22,{high:20_000,low:1,volume:1_000_000})]);
 assert.deepEqual(readV62EffortResult(append,selected().closeTime,"4h"),base);
});
test("V62 accurately distinguishes low/normal/high RVOL and compressed/typical/expanded historical range",()=>{
 assert.equal(get({volume:7,high:101,low:99})?.observedPair,"LOW_COMPRESSED");
 assert.equal(get({volume:10,high:102,low:98})?.observedPair,"NORMAL_TYPICAL");
 assert.equal(get({volume:15,high:103,low:97})?.observedPair,"HIGH_EXPANDED");
 assert.equal(get({volume:8,high:103,low:97})?.observedPair,"NORMAL_EXPANDED");
});
test("V62 UI sits inside opt-in X-Ray and cannot infer direction, trader orders or price targets",()=>{
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 const view=readFileSync(new URL("../src/components/charts/veto-charts-v62-effort-result.tsx",import.meta.url),"utf8");
 assert.match(canvas,/candleDetailsOpen && !inspectionBlocked && \(/);
 assert.match(canvas,/aria-expanded=\{candleDetailsOpen&&!inspectionBlocked\}/);
 assert.match(canvas,/useEffect\(\(\)=>\{if\(inspectionBlocked\)setCandleDetailsOpen\(false\);\},\[inspectionBlocked\]\)/);
 assert.match(canvas,/readV62EffortResult\(result\.rows,candle\.closeTime,interval\)/);
 assert.match(canvas,/<VetoChartsV62EffortResult data=\{effortContext\} ru=\{ru\} replaying=\{replaying\}/);
 assert.match(canvas,/moveContext && candle && result\.status==="READY"\s*\? readV62EffortResult/);
 assert.match(view,/data-v62-close-time/);
 assert.match(view,/data-v62-observation/);
 assert.match(view,/20 предыдущих закрытых свечей/);
 assert.doesNotMatch(view,/buySignal|sellSignal|executeTrade|submitOrder|priceTarget|absorptionConfirmed|longSignal/);
});
