import test from "node:test";
import assert from "node:assert/strict";
import {analyzeSelectedRange} from "../src/domain/veto-copilot-selected-range.ts";
import {planRangeEvidenceNavigation,resolveRangeEvidencePin} from "../src/domain/veto-range-evidence-navigation.ts";
const scope="owner:source:revision",span=3600000,start=1700000000000;
const rows=Array.from({length:70},(_,i)=>({openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100,high:i===8?110:i===12?113:101,low:i===20?90:i===24?87:99,close:i===12?112:i===24?88:100,volume:10}));
const cutoff=rows.at(-1).closeTime+1;
const report=analyzeSelectedRange(rows,{scope,first:rows[0].closeTime,last:rows.at(-1).closeTime},scope,cutoff,span);
const bar=report.structure.events[0].evidence.event;
const view={count:28,endTime:null,futureBars:5};
const plan=(visible=rows.slice(-28),r=report,s=scope,b=bar,series=rows)=>planRangeEvidenceNavigation(series,visible,view,r,s,b,cutoff,span,1);
test("visible exact receipt preserves viewport and issues immutable one-shot request",()=>{
 const p=plan(rows.slice(0,28));assert.equal(p.viewport,view);assert.deepEqual(p.request.bar,bar);assert.ok(Object.isFrozen(p.request));assert.equal(resolveRangeEvidencePin(p.request,scope,rows,0,27,cutoff,span),bar.closeTime);
});
test("offscreen receipt receives an explicit historical end with no future slots",()=>{
 const p=plan();assert.deepEqual(p.viewport,{count:28,endTime:rows[17].closeTime});assert.equal(resolveRangeEvidencePin(p.request,scope,rows,0,17,cutoff,span),bar.closeTime);assert.equal(resolveRangeEvidencePin(p.request,scope,rows,42,69,cutoff,span),null);
});
test("only issued report receipt can navigate; stale scope, altered candle or duplicate rejected",()=>{
 assert.equal(plan(undefined,null),null);assert.equal(plan(undefined,report,"other"),null);assert.equal(plan(undefined,report,scope,{...bar}),null);assert.equal(plan(undefined,report,scope,bar,rows.map((b,i)=>i===12?{...b,volume:999}:b)),null);assert.equal(plan(undefined,report,scope,bar,[...rows,rows[12]]),null);
});
test("renderer revalidates scope, exact receipt, cutoff and bounds",()=>{
 const p=plan();assert.equal(resolveRangeEvidencePin(p.request,"other",rows,0,17,cutoff,span),null);assert.equal(resolveRangeEvidencePin(p.request,scope,rows,0,17,bar.closeTime,span),null);assert.equal(resolveRangeEvidencePin(p.request,scope,rows,-1,17,cutoff,span),null);assert.equal(resolveRangeEvidencePin(p.request,scope,rows,0,17,cutoff,null),null);assert.equal(resolveRangeEvidencePin(p.request,scope,rows.map((b,i)=>i===12?{...b,volume:999}:b),0,17,cutoff,span),null);
});
test("pivot, confirmation and later return are individually navigable without changing report",()=>{
 const event=report.structure.events[0],returned=report.structure.failedBreaks[0];
 for(const b of [event.evidence.pivot,event.evidence.confirmation,returned.breakCandle,returned.returnCandle]){const p=plan(undefined,report,scope,b);assert.equal(p.request.bar.closeTime,b.closeTime);assert.equal(resolveRangeEvidencePin(p.request,scope,rows,0,rows.findIndex(x=>x.closeTime===p.viewport.endTime),cutoff,span),b.closeTime);}
 assert.equal(report.first,rows[0].closeTime);assert.equal(report.last,rows.at(-1).closeTime);
});
