import test from "node:test";
import assert from "node:assert/strict";
import {atlasAlignedVolatility} from "../src/domain/veto-atlas-aligned-volatility.ts";
import {buildEyeVolatilityReceipt} from "../src/domain/eye-volatility-source-receipt.server.ts";
const H=3600000,now=Math.floor(1796688000000/H)*H+30000,end=Math.floor(now/H)*H;
const m=(symbol,fields={})=>({symbol,markPx:100,change24hPct:0,volume24hUsd:100,openInterestUsd:50,fundingRate:0,realizedVol24hPct:null,priceObservedAt:now,volObservedAt:null,...fields});
const report=(markets,fields={})=>({source:"Hyperliquid",observedAt:now,status:"PARTIAL",upstreamStatus:"CURRENT",disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive",markets,...fields});
function observed(symbol,rate=1,offset=0,receivedAt=now){
 const last=end-offset*H,rows=Array.from({length:25},(_,i)=>({t:last-(25-i)*H,T:last-(24-i)*H-1,c:100+rate*i,s:symbol,i:"1h"}));
 const v=buildEyeVolatilityReceipt(JSON.stringify(rows),symbol,receivedAt,receivedAt);assert.ok(v);
 return m(symbol,{realizedVol24hPct:v.value,volObservedAt:v.receivedAt,volatilityReceipt:v});
}
test("same latest closed window only, deterministic members and descriptive statistics",()=>{
 const a=observed("A",0),b=observed("B",1),c=observed("C",2),r=atlasAlignedVolatility(report([c,b,a]),"ready",now);
 assert.equal(r.status,"COMPARABLE_SAMPLE");assert.deepEqual(r.comparison.items.map(x=>x.symbol),["A","B","C"]);assert.equal(r.comparison.firstCloseAt,end-24*H-1);assert.equal(r.comparison.lastCloseAt,end-1);assert.equal(r.comparison.stats.median24hPct,b.realizedVol24hPct);assert.equal(r.comparison.stats.min24hPct,0);assert.equal(r.comparison.stats.max24hPct,c.realizedVol24hPct);assert.equal(r.hashesVerified,false);assert.equal(r.admission,"NOT_ADMITTED");assert.equal(r.tradeAuthorized,false);assert.equal(r.score,null);
});
test("legacy, stale, missing and different window never enter aligned stats",()=>{
 const a=observed("A"),b=observed("B",2,1),c=m("C",{realizedVol24hPct:99,volObservedAt:now}),d=m("D",{realizedVol24hPct:99,volObservedAt:now-180001}),e=m("E"),f=observed("F",0);
 const x=atlasAlignedVolatility(report([a,b,c,d,e,f]),"ready",now).comparison;
 assert.deepEqual(x.counts,{missing:1,stale:1,legacy:1,otherWindow:1,aligned:2});assert.equal(x.count,6);assert.equal(x.stats.median24hPct,a.realizedVol24hPct/2);assert.deepEqual(x.items.map(v=>v.symbol),["A","F"]);
});
test("never choose older majority window or publish single-market comparison",()=>{
 const r=atlasAlignedVolatility(report([observed("A"),observed("B",1,1),observed("C",1,1)]),"ready",now);assert.equal(r.status,"INSUFFICIENT_ALIGNED_SAMPLE");assert.equal(r.comparison.stats,null);assert.equal(r.comparison.counts.otherWindow,2);
});
test("hour rollover retires previous-window receipts even if receipt is recent",()=>{
 const a=observed("A",1,0,end+H-500),b=observed("B",2,0,end+H-500),later=end+H+1;
 const r=atlasAlignedVolatility(report([a,b].map(x=>({...x,priceObservedAt:later})),{observedAt:later}),"ready",later);assert.equal(r.comparison.counts.otherWindow,2);assert.equal(r.comparison.stats,null);
});
test("source outage, stale report, and malformed receipt fail closed",()=>{
 const a=observed("A"),b=observed("B");for(const input of [report([a,b],{upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"}),report([a,b],{observedAt:now-180001}),report([a,{...b,volatilityReceipt:{...b.volatilityReceipt,symbol:"X"}}])])assert.equal(atlasAlignedVolatility(input,"ready",now).comparison,null);
 assert.equal(atlasAlignedVolatility(report([a,b]),"error",now).comparison,null);
});
