import test from "node:test";
import assert from "node:assert/strict";
import {atlasSentinelPairEvidence} from "../src/domain/veto-atlas-sentinel-evidence.ts";
import {buildEyeCrossMarketRelationship} from "../src/domain/eye-cross-market-relationship.ts";
const now=1796688000000;
const measured=(hours,correlation)=>({hours,status:"MEASURED",samples:hours,correlation});
const missing=(hours,samples)=>({hours,status:"INSUFFICIENT_HISTORY",samples,correlation:null});
const report=()=>({source:"Hyperliquid",instrumentType:"PERPETUAL",base:"BTC",peer:"ETH",status:"OBSERVED",observedAt:now,lastAlignedCloseAt:Math.floor(now/3600000)*3600000-1,windows:{recent24h:measured(24,.75),previous24h:measured(24,.25),sevenDays:missing(168,48)},difference24h:.5,methodology:"pearson correlation of aligned consecutive closed 1h log returns; non-causal"});
const project=(v,at=now,base="BTC",peer="ETH")=>atlasSentinelPairEvidence(v,base,peer,at);
test("verified same-venue pair is a reference only and never admitted MCI",()=>{
 const v=project(report());
 assert.equal(v.state,"PAIR_REFERENCE");
 assert.equal(v.reference.recent.correlation,.75);
 assert.equal(v.reference.previous.correlation,.25);
 assert.equal(v.reference.difference24h,.5);
 assert.equal(v.reference.recent.samples,24);
 assert.equal(v.reference.source,"Hyperliquid");
 assert.equal(v.admission,"NOT_ADMITTED");
 assert.equal(v.score,null);assert.equal(v.probability,null);assert.equal(v.tradeAuthorized,false);assert.equal(v.causalClaim,false);
});
test("missing previous window remains null rather than zero",()=>{
 const r=report();
 const v=project({...r,status:"PARTIAL",windows:{...r.windows,previous24h:missing(24,0),sevenDays:missing(168,24)},difference24h:null});
 assert.equal(v.state,"PAIR_REFERENCE");
 assert.equal(v.reference.previous.correlation,null);
 assert.equal(v.reference.difference24h,null);
});
test("stale, future, wrong instrument, wrong source or invalid delta rejected",()=>{
 const r=report();
 for(const v of [project(r,now+180001),project({...r,observedAt:now+1}),project(r,now,"SOL","ETH"),project(r,now,"BTC","SOL"),project({...r,source:"Binance"}),project({...r,instrumentType:"SPOT"}),project({...r,difference24h:0}),project({...r,lastAlignedCloseAt:now}),project(r,NaN)]){
  assert.equal(v.state,"UNAVAILABLE");assert.equal(v.reference,null);assert.equal(v.admission,"NOT_ADMITTED");assert.equal(v.tradeAuthorized,false);
 }
});
test("zero variance and malformed sample cannot be promoted",()=>{
 const r=report();
 const zero={hours:24,status:"ZERO_VARIANCE",samples:24,correlation:null};
 assert.equal(project({...r,windows:{...r.windows,recent24h:zero},difference24h:null}).reference,null);
 for(const recent24h of [{...r.windows.recent24h,samples:23},{...r.windows.recent24h,correlation:1.1},{...r.windows.recent24h,correlation:NaN}]){
  assert.equal(project({...r,windows:{...r.windows,recent24h}}).reference,null);
 }
});

test("actual existing candle calculation feeds the reference without a mock",()=>{
 const start=Math.floor(now/3600000)*3600000-49*3600000;
 const bars=Array.from({length:49},(_,i)=>{
  const t=start+i*3600000,c=100+i+(i%3)*.4;
  return {t,T:t+3600000-1,o:c,h:c,l:c,c};
 });
 const measured=buildEyeCrossMarketRelationship(bars,bars.map(b=>({...b,o:b.o*2,h:b.h*2,l:b.l*2,c:b.c*2})),"BTC","ETH",now);
 const v=project(measured);
 assert.equal(v.state,"PAIR_REFERENCE");
 assert.ok(Math.abs(v.reference.recent.correlation-1)<1e-10);
 assert.equal(v.reference.recent.samples,24);
 assert.equal(v.reference.previous.samples,24);
 assert.equal(v.admission,"NOT_ADMITTED");
 assert.equal(project({...report(),status:["OBSERVED"]}).reference,null);
});
