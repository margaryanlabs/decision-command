import assert from "node:assert/strict";
import test from "node:test";
import {calculateMr03,MR03_CONTROL_SHIFTS,MR03_PROTOCOL} from "../src/domain/research-mr03-synchrony.ts";
const now=Date.UTC(2026,9,10,16,12,10);
const end=Math.floor(now/60000)*60000,start=end-60*60000;
const point=(symbol,i,id=i.toString())=>({
  symbol,id:symbol+"-"+id,at:start+i*60000+1000,state:"WAIT",
  enteredAt:new Date(start+i*60000+1000).toISOString(),ordinal:0,previous:null,quality:null,safety:null,
});
const co=(symbol,points=[],options={})=>({symbol,points,transport:"LIVE",sourceCapped:false,...options});
const report={
  protocol:"veto-mr02-cross-asset-observed-states-v1",allSourcesObserved:true,
  rows:["BTC","ETH","SOL"].map(symbol=>({symbol,status:"OBSERVED"})),
};
const three=(xs,ys,zs)=>[co("BTC",xs.map(i=>point("BTC",i))),
  co("ETH",ys.map(i=>point("ETH",i))),
  co("SOL",zs.map(i=>point("SOL",i)))];
test("complete minute-boundary cohort yields observed overlap and fixed circular negative controls",()=>{
  const ins=three([1,3,6,8,12,25],[1,3,6,8,12,39],[1,3,6,8,12,40]);
  const r=calculateMr03(ins,report,now);
  assert.equal(r.protocol,MR03_PROTOCOL);
  assert.equal(r.status,"EXPLORATORY");
  assert.equal(r.validAlpha,false);
  assert.equal(r.tradingEnabled,false);
  assert.equal(r.statisticallyValidated,false);
  assert.equal(r.pairResults.length,3);
  assert.equal(r.pairResults[0].observedOverlap,5);
  assert.equal(r.pairResults[0].controls,MR03_CONTROL_SHIFTS.length);
  assert.ok(r.pairResults[0].shiftedMean>=0);
  assert.equal(r.markets[0].waitEntryMinutes,6);
  assert.equal(r.windowEnd,end);
  assert.equal(r.windowStart,start);
});
test("no fabrication during SSR, missing sources, source caps and low event samples",()=>{
  const rows=three([1,3,6,8,12],[1,3,6,8,12],[1,3,6,8,12]);
  const ssr=calculateMr03(rows,report,0);
  assert.equal(ssr.status,"CONNECTING");
  assert.ok(ssr.markets.every(m=>m.minuteCells.every(i=>i===null)));
  assert.ok(ssr.pairResults.every(p=>p.observedOverlap===null));
  assert.equal(calculateMr03(rows,{...report,allSourcesObserved:false},now).status,"SOURCE_INCOMPLETE");
  assert.equal(calculateMr03(rows.map((r,i)=>i===1?{...r,sourceCapped:true}:r),report,now).status,"SOURCE_INCOMPLETE");
  assert.equal(calculateMr03(rows.slice(0,2),report,now).status,"SOURCE_INCOMPLETE");
  const insufficient=calculateMr03(three([1,2],[1,2,3,4,5],[1,2,3,4,5]),report,now);
  assert.equal(insufficient.status,"LOW_EVENTS");
  assert.ok(insufficient.pairResults.every(p=>p.observedOverlap===null));
});
test("ignores duplicates, incomplete minute, different symbol, invalid time and non WAIT states",()=>{
  const xs=[point("BTC",1),point("BTC",1),point("BTC",3),point("BTC",6),point("BTC",8),point("BTC",12),
    {...point("BTC",25),state:"READY"},point("BTC",60),point("BTC",-1),
    {...point("BTC",33),at:Infinity},point("ETH",4)];
  const rows=[co("BTC",xs),co("ETH",[1,3,6,8,12].map(i=>point("ETH",i))),
    co("SOL",[1,3,6,8,12].map(i=>point("SOL",i)))];
  const r=calculateMr03(rows,report,now);
  assert.equal(r.status,"EXPLORATORY");
  assert.equal(r.markets[0].waitEntryMinutes,5);
  assert.equal(r.pairResults[0].observedOverlap,5);
});
test("phase control can exceed observed and must never be called statistically validated",()=>{
  const a=[3,10,17,24,31];
  const b=[0,7,14,21,28];
  const r=calculateMr03(three(a,b,b),report,now);
  assert.equal(r.status,"EXPLORATORY");
  assert.equal(r.pairResults[0].observedOverlap,0);
  assert.ok(r.pairResults[0].shiftedMax>=0);
  assert.equal(r.statisticallyValidated,false);
  assert.equal(r.interpretation,"DESCRIPTIVE_NEGATIVE_CONTROL_ONLY");
});
