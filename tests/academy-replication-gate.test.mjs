import assert from "node:assert/strict";
import test from "node:test";
import {syntheticDemo,DataValidationError} from "../src/domain/education/research-lab.ts";
import {
 freezeDiscoveryForReplication,evaluateReplication,oneSidedSignTail,
 REPLICATION_PROTOCOL,
} from "../src/domain/education/replication-gate.ts";
import {runDiscoveryBench} from "../src/domain/education/discovery-bench.ts";
import {normalizePublicVenueCandles,EDUCATION_HOUR_MS as H} from "../src/domain/education/market-history-normalization.ts";

function future(original=syntheticDemo(),n=250){
 const span=original.rows[1].time-original.rows[0].time,start=original.rows.at(-1).time+span;
 let close=original.rows.at(-1).close;
 const rows=Array.from({length:n},(_,i)=>{
   close*=1+.004*Math.sin(i*.51)+.01*Math.cos(i*.09);
   return {time:start+i*span,close:close};
 });
 return {kind:"synthetic",label:"EXPLICITLY SYNTHETIC / NOT A VENUE",rows};
}
test("frozen model exactly equals train-chosen Discovery candidate and cannot use confirmation for selection",()=>{
 const discovery=syntheticDemo(),frozen=freezeDiscoveryForReplication(discovery);
 const result=runDiscoveryBench(discovery);
 assert.equal(frozen.frozenModel,result.selectedCandidate);
 assert.equal(frozen.selectionTrainMae,result.trainCandidates.find(x=>x.id===frozen.frozenModel).trainMAE);
 assert.equal(frozen.selectionTrainingBoundary,result.trainBoundary);
 assert.equal(frozen.sourceLastUtc,discovery.rows.at(-1).time);
 assert.equal(frozen.approval,"RESEARCH_ONLY_NO_TRADING");
 assert.equal(frozen.sourceAuthentication,"NOT_INDEPENDENTLY_VERIFIED");
 const a=evaluateReplication(frozen,future(discovery));
 const b=evaluateReplication(frozen,future(discovery));
 assert.deepEqual(a,b);
 assert.equal(a.plan.frozenModel,frozen.frozenModel);
 assert.equal(a.heldoutPairs,209);
 assert.equal(a.pairs.at(0).timeUtc,new Date(future(discovery).rows[40].time).toISOString());
 assert.equal(a.control,"NOT_INDEPENDENTLY_VALIDATED");
 assert.equal(a.tradingAuthorized,false);
 assert.equal(a.autoPromotion,false);
 assert.equal(a.sourceAuthenticity,"UNVERIFIED");
});
test("later target close cannot leak into t forecast, even if outcome changes",()=>{
 const s=syntheticDemo(),f=freezeDiscoveryForReplication(s),futureData=future(s);
 const old=evaluateReplication(f,futureData);
 const altered={...futureData,rows:futureData.rows.map((p,i)=>i===41?{...p,close:p.close*2}:p)};
 const newer=evaluateReplication(f,altered);
 assert.equal(old.pairs[0].baselineForecastPercent,newer.pairs[0].baselineForecastPercent);
 assert.equal(old.pairs[0].frozenForecastPercent,newer.pairs[0].frozenForecastPercent);
 assert.notEqual(old.pairs[0].actualNextAbsPercent,newer.pairs[0].actualNextAbsPercent);
 assert.equal(old.plan.frozenModel,newer.plan.frozenModel);
});
test("overlap, same timestamps, wrong frequency and missing prices are fail-closed",()=>{
 const s=syntheticDemo(),f=freezeDiscoveryForReplication(s);
 const overlapping={...s,rows:s.rows.slice(-240)};
 assert.throws(()=>evaluateReplication(f,overlapping),/overlaps or precedes/);
 const wrongCadence={...future(s),rows:future(s).rows.map((p,i)=>({...p,time:p.time+i*H}))};
 assert.throws(()=>evaluateReplication(f,wrongCadence),/cadence must match/);
 const bad=future(s),gap={...bad,rows:bad.rows.map((x,i)=>i===88?{...x,time:x.time+10_000}:x)};
 assert.throws(()=>evaluateReplication(f,gap),/Missing, duplicate or irregular/);
 assert.throws(()=>evaluateReplication(f,{...bad,rows:bad.rows.slice(0,199)}),DataValidationError);
 assert.throws(()=>evaluateReplication(f,{...bad,rows:bad.rows.map((x,i)=>i===60?{...x,close:-1}:x)}),/Invalid closing/);
 assert.throws(()=>evaluateReplication(f,bad,2),/3–150/);
 assert.throws(()=>evaluateReplication({...f,approval:"LIVE_TRADE"},bad),/unreviewed frozen protocol/);
});
test("comparing two venue contracts with different instrument or source fails",()=>{
 const base=Date.UTC(2026,6,1),count=250;
 const mk=(start,coin,venue)=>{
   const candles=Array.from({length:count},(_,i)=>{
     const open=100+i*.1;
     return {openTime:start+i*H,closeTime:start+(i+1)*H-1,
       open,high:open+2,low:open-2,close:open+.5,volume:100,trades:11};
   });
   const now=start+count*H+10_000;
   return normalizePublicVenueCandles(candles,coin,now,venue);
 };
 const hist=mk(base,"BTC","Hyperliquid");
 const plan=freezeDiscoveryForReplication(hist);
 const after=base+count*H;
 assert.throws(()=>evaluateReplication(plan,mk(after,"ETH","Hyperliquid")),/Incompatible exchange/);
 assert.throws(()=>evaluateReplication(plan,mk(after,"BTC","Binance USDⓈ-M")),/Incompatible exchange/);
 const valid=evaluateReplication(plan,mk(after,"BTC","Hyperliquid"));
 assert.equal(valid.confirmationKind,"venue");
 assert.equal(valid.sourceAuthenticity,"UNVERIFIED");
});
test("sign-test exact arithmetic and attempted-family Bonferroni math are deterministic but unverified",()=>{
 assert.equal(oneSidedSignTail(5,0),1/32);
 assert.equal(oneSidedSignTail(0,5),1);
 assert.equal(oneSidedSignTail(2,2),11/16);
 assert.equal(oneSidedSignTail(-1,1),null);
 assert.equal(oneSidedSignTail(501,0),null);
 const source=syntheticDemo(),plan=freezeDiscoveryForReplication(source);
 const d=evaluateReplication(plan,future(source),8);
 assert.equal(d.testsCounted,8);
 assert.equal(d.calculationAssumptions,"BLOCK_SIGN_SYMMETRY_AND_INDEPENDENCE_UNVERIFIED");
 assert.equal(d.blockCount,Math.floor(d.heldoutPairs/REPLICATION_PROTOCOL.blockLength));
 assert.equal(d.positiveBlocks+d.negativeBlocks+d.tieBlocks,d.blockCount);
 assert.ok(d.oneSidedBlockSignP===null||d.oneSidedBlockSignP>=0&&d.oneSidedBlockSignP<=1);
 assert.equal(d.exploratoryBonferroniP,
   d.oneSidedBlockSignP===null?null:Math.min(1,8*d.oneSidedBlockSignP));
});
test("constant prices remain negative outcome with no fake positive discovery",()=>{
 const original=syntheticDemo(),f=freezeDiscoveryForReplication(original),g=future(original);
 const flat={...g,rows:g.rows.map(x=>({...x,close:100}))};
 const result=evaluateReplication(f,flat);
 assert.equal(result.baselineMAE,0);
 assert.equal(result.frozenMAE,0);
 assert.equal(result.improvementMAE,0);
 assert.equal(result.verdict,"NO_IMPROVEMENT");
 assert.equal(result.oneSidedBlockSignP, null);
 assert.equal(result.control,"NOT_INDEPENDENTLY_VALIDATED");
});
