import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";

const BASE = 1_780_000_000_000, SPAN = 3_600_000;
const bar = (i, close) => ({
  openTime: BASE + i * SPAN, closeTime: BASE + (i + 1) * SPAN - 1,
  open: close, high: close + 2, low: close - 2, close, volume: 300, trades: 10,
});
function result(extra = {}) {
  const rows = Array.from({length:95},(_,i)=>bar(i,110));
  const lows = [{index:14,price:99,time:rows[14].closeTime},
    {index:40,price:103,time:rows[40].closeTime},
    {index:65,price:108,time:rows[65].closeTime}];
  const highs = [{index:20,price:122,time:rows[20].closeTime},
    {index:49,price:126,time:rows[49].closeTime},
    {index:70,price:119,time:rows[70].closeTime}];
  return {status:"READY",rows,latestPrice:110,lastCloseTime:rows.at(-1).closeTime,
    atr14:10,direction:"UP",confirmedHighs:highs,confirmedLows:lows,
    rsi14:55,ema20:[],ema50:[],lastChangePct:0,
    supports:[],resistances:[],fibonacci:[],swing:null,...extra};
}
test("confirmed pivots have explicit right-wing delay and HH/HL/LH structure labels",()=>{
  const x=analyzeChartStructure(result());
  assert.equal(x.status,"READY");
  assert.ok(x.swings.some(p=>p.label==="HH"));
  assert.ok(x.swings.some(p=>p.label==="HL"));
  assert.ok(x.swings.some(p=>p.label==="LH"));
  assert.ok(x.swings.every(p=>p.confirmedAtIndex===p.index+3));
});
test("trendlines expose exactly two source anchors and price per bar, not confidence",()=>{
  const x=analyzeChartStructure(result());
  assert.equal(x.trendlines.length,2);
  for(const line of x.trendlines){
    assert.equal(line.anchors.length,2);
    assert.ok(line.anchors[0].index<line.anchors[1].index);
    assert.ok(Number.isFinite(line.slopePerBar));
    assert.ok(!("confidence" in line));
  }
});
test("two closed bars past the support line mark a breach, not a forecast",()=>{
  const base=result();
  // Last two low pivots define ascending support. Following closes well below projection.
  const rows=base.rows.map((c,i)=>i>=69?bar(i,95):c);
  const x=analyzeChartStructure({...base,rows,latestPrice:rows.at(-1).close});
  const line=x.trendlines.find(v=>v.side==="support");
  assert.equal(line?.status,"BROKEN");
  assert.equal(line?.brokenAtIndex,70);
});
test("cannot claim a structure break before the relevant pivot has 3 right-side confirmations",()=>{
  const x=result();const rows=x.rows.map((c,i)=>i===50?bar(i,128):c);
  const events=analyzeChartStructure({...x,rows}).events;
  assert.ok(events.every(ev=>ev.index>ev.brokenPivot.index+3));
  // High pivot at index 49 is only available after bar 52 closes.
  assert.ok(!events.some(ev=>ev.index===50&&ev.brokenPivot.index===49));
});
test("historical as-of snapshot cannot include events from an appended future",()=>{
  const base=result();
  const before=analyzeChartStructure(base);
  const rows=[...base.rows,...Array.from({length:20},(_,j)=>bar(95+j,300))];
  const future=analyzeChartStructure({...base,rows});
  const prefix=analyzeChartStructure({...base,rows:rows.slice(0,95)});
  assert.deepEqual(prefix,before);
  assert.ok(future.events.every(e=>e.index<rows.length));
});
test("stale and insufficient sources never draw structure or trendlines",()=>{
  for(const status of ["STALE","INSUFFICIENT"]){
    const x=analyzeChartStructure(result({status}));
    assert.deepEqual(x.trendlines,[]);
    assert.deepEqual(x.events,[]);
  }
});
test("implausibly steep trendlines are withheld rather than projected",()=>{
  const x=result();const lows=[
    {index:14,price:11,time:1},{index:40,price:20,time:2},
    {index:65,price:900,time:3}
  ];
  const a=analyzeChartStructure({...x,confirmedLows:lows});
  assert.ok(!a.trendlines.some(v=>v.side==="support"));
});

test("structure panel never calls raw ACTIVE a live revalidated signal",()=>{
 const view=readFileSync(new URL("../src/components/charts/veto-charts-structure-panel.tsx",import.meta.url),"utf8");
 const owner=readFileSync(new URL("../src/components/charts/veto-charts-intelligence-panel.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../src/components/charts/veto-charts-intelligence-panel.css",import.meta.url),"utf8");
 assert.match(owner,/lastCloseTime=\{result\.lastCloseTime\}/);
 assert.match(view,/lastCloseTime: number \| null/);
 assert.match(view,/Number\.isSafeInteger\(lastCloseTime\)/);
 assert.match(view,/timeZone:"UTC"/);
 assert.match(view,/line\.status==="ACTIVE"\?\(ru\?"В этом срезе":"In this slice"\)/);
 assert.match(view,/Evaluated through last closed bar:/);
 assert.match(view,/Review time unavailable/);
 assert.match(css,/\.v7-line-asof\{[^}]*overflow-wrap:anywhere/);
 assert.match(css,/\.v7-line-row strong\{[^}]*min-width:0;overflow-wrap:anywhere/);
 assert.doesNotMatch(view,/line\.status==="ACTIVE"\?\(ru\?"Действует":"Active"\)/);
 const section=css.slice(css.indexOf(".v7-structure{"),css.indexOf("@media(prefers-reduced-motion:reduce){.v7-structure-line"));
 assert.doesNotMatch(section,/#(?:ef9d8e|ffbcad|f78b78|eea090|e59b85)/i);
 assert.match(section,/#681A2B/);
});


test("structure is independent of pivot ordering and identical duplicate receipts",()=>{
 const base=result();
 const canonical=analyzeChartStructure(base);
 const altered={...base,confirmedHighs:[...base.confirmedHighs.toReversed(),{...base.confirmedHighs[0]}],
  confirmedLows:[...base.confirmedLows.toReversed(),{...base.confirmedLows[1]}]};
 assert.deepEqual(analyzeChartStructure(altered),canonical);
 assert.deepEqual(altered.confirmedHighs[0],base.confirmedHighs.at(-1));
});
test("invalid pivot indexes, foreign timestamps and conflicting versions do not produce structure",()=>{
 const base=result(),p=base.confirmedHighs[0];
 const clean=analyzeChartStructure(base);
 const invalid=[{...p,index:14.5},{...p,time:p.time+1},{...p,price:0},{...p,index:Infinity}];
 assert.deepEqual(analyzeChartStructure({...base,confirmedHighs:[...base.confirmedHighs,...invalid]}),clean);
 const expected=analyzeChartStructure({...base,confirmedHighs:base.confirmedHighs.slice(1)});
 assert.deepEqual(analyzeChartStructure({...base,confirmedHighs:[...base.confirmedHighs,{...p,price:p.price+1}]}),expected);
 assert.deepEqual(analyzeChartStructure({...base,confirmedHighs:[{...p,price:p.price+1},...base.confirmedHighs]}),expected);
});
test("descending support must never project a nonpositive financial price",()=>{
 const base=result();
 const rows=base.rows.map((c,i)=>({...bar(i,50),high:200,low:1}));
 const lows=[{index:14,price:100,time:rows[14].closeTime},{index:40,price:20,time:rows[40].closeTime}];
 const x=analyzeChartStructure({...base,rows,latestPrice:50,confirmedLows:lows,confirmedHighs:[]});
 assert.equal(x.trendlines.length,0);
 assert.ok(x.events.every(e=>Number.isFinite(e.breakTolerance)));
});

test("failed upside break is separate point-in-time evidence, never a retroactive BOS revision",()=>{
 const base=result();
 const rows=base.rows.map((c,i)=>i===74?bar(i,125):i===76?bar(i,118):i===75?bar(i,121):c);
 const atBreak=analyzeChartStructure({...base,rows:rows.slice(0,75),latestPrice:125});
 const after=analyzeChartStructure({...base,rows:rows.slice(0,77),latestPrice:118});
 const original=atBreak.events.find(e=>e.index===74);
 assert.ok(original);
 assert.deepEqual(atBreak.failedBreaks,[]);
 assert.deepEqual(after.events.find(e=>e.index===74),original);
 assert.deepEqual(after.failedBreaks,[{direction:"UP",breakIndex:74,breakTime:rows[74].closeTime,index:76,time:rows[76].closeTime,close:118,pivotPrice:119,availableBars:77}]);
});
test("failed downside break is reported once at the first closed return through the pivot",()=>{
 const base=result();
 const rows=base.rows.map((c,i)=>i===74?bar(i,104):i===75?bar(i,110):c);
 const x=analyzeChartStructure({...base,rows});
 assert.equal(x.failedBreaks.filter(e=>e.breakIndex===74).length,1);
 assert.deepEqual(x.failedBreaks.find(e=>e.breakIndex===74),{direction:"DOWN",breakIndex:74,breakTime:rows[74].closeTime,index:75,time:rows[75].closeTime,close:110,pivotPrice:108,availableBars:76});
});
test("touching the pivot or returning after the three-bar observation window is not a failed break",()=>{
 const base=result();
 const rows=base.rows.map((c,i)=>i===74?bar(i,125):i>=75&&i<=77?bar(i,119):c);
 const x=analyzeChartStructure({...base,rows});
 assert.ok(x.events.some(e=>e.index===74));
 assert.ok(!x.failedBreaks.some(e=>e.breakIndex===74));
 assert.deepEqual(analyzeChartStructure({...base,rows,status:"STALE"}).failedBreaks,[]);
});
