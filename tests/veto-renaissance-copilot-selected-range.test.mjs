import test from "node:test";
import assert from "node:assert/strict";
import {activeRange,markRangeBoundary,analyzeSelectedRange,visibleRangeIndices} from "../src/domain/veto-copilot-selected-range.ts";
const start=1700000000000,span=3600000,scope="owner:slice:source";
const bars=Array.from({length:8},(_,i)=>({openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100+i,high:104+i,low:98+i,close:102+i,volume:10+i}));
const selection={scope,first:bars[1].closeTime,last:bars[4].closeTime};
const cutoff=bars.at(-1).closeTime+1;
test("A/B selection only accepts visible closed endpoints and normalizes reverse order",()=>{
 const a=markRangeBoundary(null,scope,bars,bars[4].closeTime);
 assert.deepEqual(a,{scope,first:bars[4].closeTime,last:null});
 assert.equal(markRangeBoundary(a,scope,bars,bars[4].closeTime),a);
 assert.deepEqual(markRangeBoundary(a,scope,bars,bars[1].closeTime),selection);
 assert.equal(markRangeBoundary(a,scope,bars,cutoff),null);
 assert.equal(activeRange(selection,"other"),null);
 assert.equal(activeRange(selection,null),null);
});
test("range measures only selected bars, independent of candles outside A/B",()=>{
 const r=analyzeSelectedRange(bars,selection,scope,cutoff,span);
 assert.equal(r.count,4);assert.equal(r.open,101);assert.equal(r.close,106);
 assert.equal(r.high,108);assert.equal(r.low,99);assert.equal(r.volume,50);
 assert.equal(r.up,4);assert.equal(r.down,0);assert.equal(r.flat,0);
 assert.ok(Math.abs(r.changePct-(106/101-1)*100)<1e-10);
 assert.ok(Math.abs(r.realizedPct-Math.hypot(Math.log(104/103),Math.log(105/104),Math.log(106/105))*100)<1e-10);
 const changed=bars.map((b,i)=>i<1||i>4?{...b,high:99999,volume:99999}:b);
 assert.deepEqual(analyzeSelectedRange(changed,selection,scope,cutoff,span),r);
});
test("reject wrong scope, future cutoff, missing, duplicated, gapped or invalid bars",()=>{
 assert.equal(analyzeSelectedRange(bars,selection,"other",cutoff,span),null);
 assert.equal(analyzeSelectedRange(bars,selection,scope,selection.last,span),null);
 assert.equal(analyzeSelectedRange(bars,selection,scope,cutoff,null),null);
 assert.equal(analyzeSelectedRange(bars.filter((_,i)=>i!==2),selection,scope,cutoff,span),null);
 assert.equal(analyzeSelectedRange([...bars,bars[1]],selection,scope,cutoff,span),null);
 assert.equal(analyzeSelectedRange(bars.map((b,i)=>i===2?{...b,high:1}:b),selection,scope,cutoff,span),null);
 assert.equal(analyzeSelectedRange(bars.map((b,i)=>i===2?{...b,closeTime:b.closeTime-200}:b),selection,scope,cutoff,span),null);
 assert.ok(analyzeSelectedRange(bars.map((b,i)=>i===2?{...b,closeTime:b.closeTime+1}:b),selection,scope,cutoff,span));
});
test("local pivots need three bars on both sides inside the range",()=>{
 const sample=bars.map((b,i)=>({...b,high:i===3?200:b.high,low:i===3?1:b.low}));
 const whole={scope,first:bars[0].closeTime,last:bars[7].closeTime};
 const r=analyzeSelectedRange(sample,whole,scope,cutoff,span);
 assert.equal(r.confirmedHighs,1);assert.equal(r.confirmedLows,1);
 const short={scope,first:bars[0].closeTime,last:bars[5].closeTime};
 const s=analyzeSelectedRange(sample,short,scope,cutoff,span);
 assert.equal(s.confirmedHighs,0);assert.equal(s.confirmedLows,0);
});
test("range cap and plot clipping never invent future bars",()=>{
 const big=Array.from({length:201},(_,i)=>({...bars[0],openTime:start+i*span,closeTime:start+(i+1)*span-1}));
 assert.equal(analyzeSelectedRange(big,{scope,first:big[0].closeTime,last:big[200].closeTime},scope,big[200].closeTime+1,span),null);
 assert.deepEqual(visibleRangeIndices(bars,selection,2,6),{start:2,end:4});
 assert.equal(visibleRangeIndices(bars,selection,5,7),null);
 assert.equal(visibleRangeIndices(bars,selection,0,8),null);
});

// Cycle 041: the range uses the real native structure engine on its own prefix.
const localStructureBars=Array.from({length:70},(_,i)=>{
 const close=i===12?112:i===24?88:100;
 return {openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100,high:i===8?110:i===12?113:101,low:i===20?90:i===24?87:99,close,volume:10};
});
const reportFor=(rows,first=0,last=rows.length-1)=>analyzeSelectedRange(rows,{scope,first:rows[first].closeTime,last:rows[last].closeTime},scope,rows.at(-1).closeTime+1,span);
test("native range structure identifies BOS, candidate shift and observed failed breaks",()=>{
 const report=reportFor(localStructureBars);
 assert.ok(report.structure);
 const {events,failedBreaks}=report.structure;
 assert.deepEqual(events.map(e=>e.kind),["BOS_UP","SHIFT_CANDIDATE_DOWN"]);
 assert.equal(events[0].pivotTime,localStructureBars[8].closeTime);
 assert.equal(events[0].pivotConfirmedAt,localStructureBars[11].closeTime);
 assert.equal(events[0].time,localStructureBars[12].closeTime);
 assert.equal(events[0].close,112);
 assert.ok(events[0].tolerance>0);
 assert.equal(events[1].pivotTime,localStructureBars[20].closeTime);
 assert.deepEqual(failedBreaks.map(e=>e.time),[localStructureBars[13].closeTime,localStructureBars[25].closeTime]);
 assert.ok(Object.isFrozen(events)&&Object.isFrozen(events[0]));
});
test("short range is explicitly insufficient rather than an empty native event list",()=>{
 assert.equal(reportFor(localStructureBars,0,63).structure,null);
 assert.ok(reportFor(localStructureBars,0,64).structure);
});
test("wick-only movement does not create a close-based BOS",()=>{
 const wickOnly=localStructureBars.map(b=>({...b,close:100}));
 const r=reportFor(wickOnly);
 assert.deepEqual(r.structure.events,[]);
 assert.deepEqual(r.structure.failedBreaks,[]);
});
test("no pre-A or post-B observations enter structure evidence",()=>{
 const first=2,last=66,base=reportFor(localStructureBars,first,last);
 const changed=localStructureBars.map((b,i)=>i<first||i>last?{...b,high:999999,low:1,close:50000,volume:99999}:b);
 assert.deepEqual(reportFor(changed,first,last),base);
 assert.ok(base.structure.events.every(e=>e.pivotTime>=base.first&&e.pivotConfirmedAt<e.time&&e.time<=base.last));
 assert.ok(base.structure.failedBreaks.every(e=>e.breakTime>=base.first&&e.time<=base.last));
});
test("range report binds native events and returns to exact in-range OHLCV receipts",()=>{
 const r=reportFor(localStructureBars),[up,down]=r.structure.events;
 assert.deepEqual(up.evidence,{pivot:localStructureBars[8],confirmation:localStructureBars[11],event:localStructureBars[12]});
 assert.deepEqual(down.evidence,{pivot:localStructureBars[20],confirmation:localStructureBars[23],event:localStructureBars[24]});
 assert.deepEqual(r.structure.failedBreaks[0].breakCandle,localStructureBars[12]);
 assert.deepEqual(r.structure.failedBreaks[0].returnCandle,localStructureBars[13]);
 assert.ok(Object.isFrozen(up.evidence)&&Object.isFrozen(up.evidence.event));
});
