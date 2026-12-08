import test from "node:test";
import assert from "node:assert/strict";
import {nativeInspectorWindow,nativeInspectorHistory,nativeInspectorRvol} from "../src/domain/veto-native-candle-inspector.ts";
const span=3600000,start=1700000000000;
const rows=Array.from({length:30},(_,i)=>({openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100,high:103,low:97,close:101,volume:i===22?30:10,trades:5}));
const time=rows[22].closeTime,cutoff=rows.at(-1).closeTime+1;
test("exact 21-bar history supports RVOL without later candle data",()=>{
 const h=nativeInspectorHistory(rows,time,cutoff,span);assert.deepEqual(h,rows.slice(2,23));assert.equal(nativeInspectorRvol(h),3);
 const changed=rows.map((r,i)=>i>22?{...r,volume:1e9,high:1e9}:r);assert.deepEqual(nativeInspectorHistory(changed,time,cutoff,span),h);
});
test("history rejects insufficient, gapped, duplicate, malformed and future input",()=>{
 assert.equal(nativeInspectorHistory(rows,rows[19].closeTime,cutoff,span),null);
 assert.equal(nativeInspectorHistory(rows.filter((_,i)=>i!==15),time,cutoff,span),null);
 assert.equal(nativeInspectorHistory([...rows,rows[15]],time,cutoff,span),null);
 assert.equal(nativeInspectorHistory(rows.map((r,i)=>i===15?{...r,volume:-1}:r),time,cutoff,span),null);
 assert.equal(nativeInspectorHistory(rows,time,time,span),null);
 assert.equal(nativeInspectorHistory(rows,time,cutoff,null),null);
});
test("comparison admits exact contiguous anchor-to-target segment only",()=>{
 const a=rows[4].closeTime,b=rows[9].closeTime;
 assert.deepEqual(nativeInspectorWindow(rows,a,b,cutoff,span),rows.slice(4,10));
 assert.equal(nativeInspectorWindow(rows,b,a,cutoff,span),null);
 assert.equal(nativeInspectorWindow(rows,a+1,b,cutoff,span),null);
 assert.equal(nativeInspectorWindow(rows.filter((_,i)=>i!==7),a,b,cutoff,span),null);
 assert.equal(nativeInspectorWindow([...rows,rows[7]],a,b,cutoff,span),null);
});
test("zero and overflowing volume baselines are withheld",()=>{
 const h=nativeInspectorHistory(rows,time,cutoff,span);
 assert.equal(nativeInspectorRvol(h.map((r,i)=>i<20?{...r,volume:0}:r)),null);
 assert.equal(nativeInspectorRvol(h.map((r,i)=>i<20?{...r,volume:Number.MAX_VALUE}:r)),null);
 assert.equal(nativeInspectorRvol(null),null);
});
