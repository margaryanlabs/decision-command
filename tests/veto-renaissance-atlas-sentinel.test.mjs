import test from "node:test";
import assert from "node:assert/strict";
import {atlasSentinelObservation} from "../src/domain/veto-atlas-sentinel-observation.ts";
const now=1796688000000;
const report=(values,at=now)=>({source:"Hyperliquid",observedAt:at,status:"PARTIAL",upstreamStatus:"CURRENT",disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive",markets:values.map((change24hPct,i)=>({symbol:"A"+i,markPx:100,change24hPct,volume24hUsd:1000,openInterestUsd:500,fundingRate:0,realizedVol24hPct:null,priceObservedAt:at,volObservedAt:null}))});
test("same venue sample breadth and even/odd medians are descriptive only",()=>{
 const v=atlasSentinelObservation(report([-5,2,0,-1]),"ready",now);
 assert.equal(v.state,"OBSERVED_SAMPLE");
 assert.deepEqual(v.breadth,{count:4,down:2,up:1,flat:1,medianChangePct:-0.5,minChangePct:-5,maxChangePct:2});
 assert.equal(atlasSentinelObservation(report([3,-1,2]),"ready",now).breadth.medianChangePct,2);
 for(const key of ["score","probability","riskSeverity"])assert.equal(v[key],null);
 assert.equal(v.tradeAuthorized,false);assert.equal(v.calibratedRisk,false);
 assert.equal(v.monitoring,"NOT_ATTESTED");
});
test("cached, stale, future, incomplete and unready samples do not produce breadth",()=>{
 const r=report([1,2]);
 for(const candidate of [{...r,upstreamStatus:undefined},{...r,upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"},{...r,source:"other"},report([1,2],now-180001),report([1,2],now+1),report([1]),report([])]){
  assert.equal(atlasSentinelObservation(candidate,"ready",now).breadth,null);
 }
 for(const state of ["loading","error"])assert.equal(atlasSentinelObservation(r,state,now).breadth,null);
 assert.equal(atlasSentinelObservation(r,"ready",NaN).breadth,null);
});
test("existing source parser and additional bounds reject malformed data",()=>{
 const r=report([1,2]);
 for(const candidate of [{...r,markets:[r.markets[0],r.markets[0]]},{...r,markets:[r.markets[0],{...r.markets[1],priceObservedAt:now-1}]},{...r,markets:[r.markets[0],{...r.markets[1],markPx:0}]},report([-100,2]),report([NaN,2]),report([1e10,2]),report(Array(61).fill(0))]){
  const v=atlasSentinelObservation(candidate,"ready",now);
  assert.equal(v.state,"UNAVAILABLE");assert.equal(v.breadth,null);assert.equal(v.tradeAuthorized,false);assert.equal(v.score,null);
 }
});
