import test from "node:test";
import assert from "node:assert/strict";
import {candleGeometry,historicalCandlePrefix,nearestReconstructedLevel} from "../src/domain/veto-candle-forensics.ts";
const span=3600000,start=1700000000000;
const rows=Array.from({length:70},(_,i)=>({openTime:start+i*span,closeTime:start+(i+1)*span-1,open:100,high:110,low:90,close:105,volume:10}));
const time=rows[64].closeTime,cutoff=rows.at(-1).closeTime+1;
test("shared candle geometry is directional-neutral and handles zero and malformed ranges",()=>{
 assert.deepEqual(candleGeometry({open:92,high:110,low:90,close:108}),{body:80,upper:10,lower:10,location:90,shape:"BODY"});
 assert.equal(candleGeometry({open:108,high:110,low:90,close:92}).shape,"BODY");
 assert.equal(candleGeometry({open:91,high:110,low:90,close:92}).shape,"UPPER");
 assert.equal(candleGeometry({open:108,high:110,low:90,close:109}).shape,"LOWER");
 assert.deepEqual(candleGeometry({open:100,high:100,low:100,close:100}),{body:null,upper:null,lower:null,location:null,shape:"ZERO"});
 assert.equal(candleGeometry({open:100,high:99,low:90,close:101}),null);
});
test("historical prefix terminates at selected closed candle and ignores later prices",()=>{
 const prefix=historicalCandlePrefix(rows,time,cutoff,span);assert.deepEqual(prefix,rows.slice(0,65));
 assert.deepEqual(historicalCandlePrefix(rows.map((b,i)=>i>64?{...b,high:1e9,volume:1e9}:b),time,cutoff,span),prefix);
});
test("historical reconstruction refuses gaps, duplicate, wrong span and future cutoff",()=>{
 assert.equal(historicalCandlePrefix(rows.filter((_,i)=>i!==20),time,cutoff,span),null);
 assert.equal(historicalCandlePrefix([...rows,rows[20]],time,cutoff,span),null);
 assert.equal(historicalCandlePrefix(rows,time,cutoff,span*2),null);
 assert.equal(historicalCandlePrefix(rows,time,time,span),null);
 assert.equal(historicalCandlePrefix(rows,time,NaN,span),null);
});
test("nearest reconstructed level rejects future, malformed and missing candidates",()=>{
 const a={price:100,firstTime:1,lastTime:2},b={price:110,firstTime:3,lastTime:4},future={price:105,firstTime:1,lastTime:time+1};
 assert.equal(nearestReconstructedLevel([b,a,future],105,time),a);
 assert.equal(nearestReconstructedLevel([future,{price:0,firstTime:1,lastTime:2}],105,time),null);
 assert.equal(nearestReconstructedLevel([a],NaN,time),null);
});
