import test from "node:test";
import assert from "node:assert/strict";
import {atlasSentinelCoverage} from "../src/domain/veto-atlas-sentinel-coverage.ts";
const now=1796688000000;
const m=(symbol,fields={})=>({symbol,markPx:100,change24hPct:0,volume24hUsd:100,openInterestUsd:50,fundingRate:0,realizedVol24hPct:null,priceObservedAt:now,volObservedAt:null,...fields});
const r=(markets,fields={})=>({source:"Hyperliquid",observedAt:now,status:"PARTIAL",upstreamStatus:"CURRENT",disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive",markets,...fields});
test("coverage separates turnover, funding signs and fresh volatility",()=>{
 const v=atlasSentinelCoverage(r([m("A",{fundingRate:0.01,realizedVol24hPct:2,volObservedAt:now}),m("B",{openInterestUsd:150,fundingRate:-0.01,realizedVol24hPct:4,volObservedAt:now-100}),m("C",{volume24hUsd:0})]),"ready",now);
 assert.equal(v.status,"OBSERVED");assert.deepEqual(v.coverage,{count:3,turnover:{count:2,zeroVolume:1,invalidRatio:0,medianOiToVolume24h:1},funding:{positive:1,negative:1,flat:1,intervalVerified:false},volatility:{count:2,missing:1,stale:0,median24hPct:3,alignedWindowsVerified:false}});
 assert.equal(v.admission,"NOT_ADMITTED");assert.equal(v.score,null);assert.equal(v.probability,null);assert.equal(v.tradeAuthorized,false);
});
test("missing and stale volatility remain unknown, not zero",()=>{
 const v=atlasSentinelCoverage(r([m("A"),m("B",{realizedVol24hPct:9,volObservedAt:now-180001}),m("C",{realizedVol24hPct:8,volObservedAt:now+1})]),"ready",now).coverage.volatility;
 assert.deepEqual(v,{count:0,missing:1,stale:2,median24hPct:null,alignedWindowsVerified:false});
});
test("zero turnover and overflowing ratio excluded, zero OI remains valid",()=>{
 const v=atlasSentinelCoverage(r([m("A",{volume24hUsd:0}),m("B",{volume24hUsd:Number.MIN_VALUE,openInterestUsd:Number.MAX_VALUE}),m("C",{openInterestUsd:0})]),"ready",now).coverage.turnover;
 assert.deepEqual(v,{count:1,zeroVolume:1,invalidRatio:1,medianOiToVolume24h:0});
 assert.equal(atlasSentinelCoverage(r([m("A",{volume24hUsd:0})]),"ready",now).coverage.turnover.medianOiToVolume24h,null);
});
test("invalid, cached, stale or future source cannot become observations",()=>{
 for(const input of [r([m("A")],{upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"}),r([m("A"),m("A")]),r([m("A",{fundingRate:NaN})]),r([m("A",{priceObservedAt:now-180001})],{observedAt:now-180001}),r([m("A",{priceObservedAt:now+1})],{observedAt:now+1})])assert.equal(atlasSentinelCoverage(input,"ready",now).coverage,null);
 assert.equal(atlasSentinelCoverage(r([m("A")]),"error",now).coverage,null);
});
