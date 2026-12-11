import test from "node:test";
import assert from "node:assert/strict";
import {historicalCandlePrefix} from "../src/domain/veto-candle-forensics.ts";
import {analyzeChartStructure} from "../src/domain/veto-charts-structure.ts";
import {exactStructureEvidence} from "../src/domain/veto-exact-candle-evidence.ts";
const span=3600000,start=Math.floor(1700000000000/span)*span;
const rows=Array.from({length:72},(_,i)=>({openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100,high:i===60?110:i===64?114:102,low:i===30?90:98,close:i===64?112:100,volume:10,trades:5}));
const time=rows[64].closeTime,cutoff=rows.at(-1).closeTime+1;
// Synthetic pivot input, real detector and evidence engine. AutoChart pivot
// extraction itself is exercised by the separate full integration suite.
test("selected candle prefix yields exact BOS receipt in real structure detector",()=>{
 const prefix=historicalCandlePrefix(rows,time,cutoff,span);assert.ok(prefix);
 const result=analyzeChartStructure({status:"READY",latestPrice:112,atr14:5,confirmedHighs:[{index:60,time:rows[60].closeTime,price:110}],confirmedLows:[{index:30,time:rows[30].closeTime,price:90}],rows:prefix});
 const event=result.events.find(e=>e.kind==="BOS_UP"&&e.time===time);assert.ok(event);
 const evidence=exactStructureEvidence(prefix,{kind:event.kind,time:event.time,close:event.close,pivotTime:event.brokenPivot.time,pivotConfirmedAt:prefix[event.brokenPivot.index+3].closeTime,pivotPrice:event.brokenPivot.price},time+1,span);
 assert.ok(evidence);assert.equal(evidence.pivot.closeTime,rows[60].closeTime);assert.equal(evidence.confirmation.closeTime,rows[63].closeTime);assert.equal(evidence.event.closeTime,time);
});
