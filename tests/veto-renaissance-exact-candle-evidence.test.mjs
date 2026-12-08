import test from "node:test";
import assert from "node:assert/strict";
import {exactCandleEvidence,exactStructureEvidence} from "../src/domain/veto-exact-candle-evidence.ts";
const span=3600000,start=1700000000000;
const rows=Array.from({length:10},(_,i)=>({openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100,high:i===3?110:i===7?114:101,low:99,close:i===7?112:100,volume:10+i}));
const cutoff=rows.at(-1).closeTime+1;
const e={kind:"BOS_UP",time:rows[7].closeTime,close:112,pivotTime:rows[3].closeTime,pivotConfirmedAt:rows[6].closeTime,pivotPrice:110};
test("receipt copies exact closed bar with immutable OHLCV and timestamps",()=>{
 const r=exactCandleEvidence(rows,e.time,cutoff,span);assert.deepEqual(r,rows[7]);assert.ok(Object.isFrozen(r));assert.notEqual(r,rows[7]);
});
test("receipt refuses nearest timestamp, duplicate, open/future and invalid OHLCV",()=>{
 assert.equal(exactCandleEvidence(rows,e.time-1,cutoff,span),null);
 assert.equal(exactCandleEvidence([...rows,rows[7]],e.time,cutoff,span),null);
 assert.equal(exactCandleEvidence(rows,e.time,e.time,span),null);
 assert.equal(exactCandleEvidence(rows,e.time,cutoff,null),null);
 for(const patch of [{volume:-1},{high:99},{close:Infinity},{openTime:rows[7].openTime+100}])assert.equal(exactCandleEvidence(rows.map((b,i)=>i===7?{...b,...patch}:b),e.time,cutoff,span),null);
});
test("structure evidence binds pivot, three-wing confirmation and event exactly",()=>{
 const r=exactStructureEvidence(rows,e,cutoff,span);assert.deepEqual(r,{pivot:rows[3],confirmation:rows[6],event:rows[7]});assert.ok(Object.isFrozen(r));
 assert.deepEqual(exactStructureEvidence(rows,{...e,kind:"SHIFT_CANDIDATE_UP"},cutoff,span),r);
});
test("reject wrong price, reversed timestamps, missing wing, equal high, duplicate and unsupported kind",()=>{
 for(const patch of [{close:111},{pivotPrice:109},{pivotConfirmedAt:e.time},{pivotConfirmedAt:rows[5].closeTime},{kind:"BUY"}])assert.equal(exactStructureEvidence(rows,{...e,...patch},cutoff,span),null);
 assert.equal(exactStructureEvidence(rows.filter((_,i)=>i!==5),e,cutoff,span),null);
 assert.equal(exactStructureEvidence(rows.map((b,i)=>i===4?{...b,high:110}:b),e,cutoff,span),null);
 assert.equal(exactStructureEvidence([...rows,rows[6]],e,cutoff,span),null);
});
test("post-event data never changes receipt; cutoff still enforced",()=>{
 const r=exactStructureEvidence(rows,e,cutoff,span);
 assert.deepEqual(exactStructureEvidence(rows.map((b,i)=>i>7?{...b,high:1e6,volume:99999}:b),e,cutoff,span),r);
 assert.equal(exactStructureEvidence(rows,e,e.time,span),null);
});
