import test from "node:test";
import assert from "node:assert/strict";
import {reconstructCandleForensics} from "../src/domain/veto-historical-candle-forensics.ts";
const span=3600000,start=Math.floor(1700000000000/span)*span;
const rows=Array.from({length:72},(_,i)=>({openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100,high:i===60?110:i===64?114:102,low:i===30?90:98,close:i===64?112:100,volume:10,trades:5}));
const time=rows[64].closeTime,cutoff=rows.at(-1).closeTime+1;
const calculate=(series=rows,venue="binance-usdm",interval="1h",asOf=cutoff)=>reconstructCandleForensics(series,time,asOf,venue,interval);
test("real AutoChart and structure detector reconstruct a closed prefix with exact BOS receipt",()=>{
 const report=calculate();assert.ok(report);assert.equal(report.historyBars,65);assert.equal(report.structureReady,true);
 assert.ok(report.level);assert.ok(report.level.lastTime<=time);
 const event=report.events.find(e=>e.kind==="BOS_UP");assert.ok(event);assert.equal(event.evidence.event.closeTime,time);assert.equal(event.evidence.pivot.closeTime,rows[60].closeTime);assert.equal(event.evidence.confirmation.closeTime,rows[63].closeTime);
});
test("real reconstruction does not depend on later prices or the later valid cutoff",()=>{
 const report=calculate();assert.ok(report);
 const modified=rows.map((r,i)=>i>64?{...r,high:1e6,low:1,volume:1e6}:r);
 assert.deepEqual(calculate(modified),report);assert.deepEqual(calculate(rows.slice(0,65),"binance-usdm","1h",time+1),report);
});
test("real reconstruction rejects unsupported venue/span, gaps, duplicates and trades admission failure",()=>{
 assert.equal(calculate(rows,"hyperliquid","6h"),null);assert.equal(calculate(rows,"binance-usdm","4h"),null);
 assert.equal(calculate(rows.filter((_,i)=>i!==20)),null);assert.equal(calculate([...rows,rows[20]]),null);
 assert.equal(calculate(rows.map((r,i)=>i===20?{...r,trades:-1}:r)),null);assert.equal(calculate(rows,"binance-usdm","1h",time),null);
});
test("insufficient history does not become a valid reconstruction",()=>{
 assert.equal(calculate(rows.slice(10)),null);
});
