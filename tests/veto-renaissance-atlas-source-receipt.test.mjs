import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildEyeMarketSourceReport} from "../src/domain/eye-market-source-receipt.server.ts";
import {parseVerifiedEyeMarketReport} from "../src/domain/eye-lite-market.ts";
import {atlasSentinelCoverage} from "../src/domain/veto-atlas-sentinel-coverage.ts";
const at=1796688000000;
const raw=JSON.stringify([{universe:[{name:"BTC"},{name:"ETH"}]},[{markPx:"100",prevDayPx:"90",dayNtlVlm:"1000",openInterest:"5",funding:"0.001"},{markPx:"50",prevDayPx:"55",dayNtlVlm:"2000",openInterest:"4",funding:"-0.001"}]]);
const digest=x=>createHash("sha256").update(x,"utf8").digest("hex");
test("source receipt binds actual decoded text, selected base fields and receipt clock",()=>{
 const r=buildEyeMarketSourceReport(raw,at,at+500),p=r.sourceReceipt;
 assert.equal(r.observedAt,at+500);assert.equal(r.markets[0].priceObservedAt,at+500);assert.equal(p.requestedAt,at);assert.equal(p.receivedAt,at+500);assert.equal(p.selectedCount,2);assert.equal(p.decodedTextSha256,digest(raw));
 const {receiptSha256,...body}=p;assert.equal(receiptSha256,digest(JSON.stringify(body)));assert.equal(p.normalizedBaseSha256,digest(JSON.stringify(r.markets.map(m=>[m.symbol,m.markPx,m.change24hPct,m.volume24hUsd,m.openInterestUsd,m.fundingRate,m.priceObservedAt]))));assert.equal(p.rightsStatus,"UNREVIEWED");assert.equal(p.providerAttested,false);
 assert.equal(parseVerifiedEyeMarketReport(r,at+500),r);assert.equal(atlasSentinelCoverage(r,"ready",at+500).admission,"NOT_ADMITTED");
});
test("changed raw payload and changed normalized prices change appropriate digests",()=>{
 const a=buildEyeMarketSourceReport(raw,at,at),b=buildEyeMarketSourceReport(raw+" ",at,at),c=buildEyeMarketSourceReport(raw.replace('"100"','"101"'),at,at);
 assert.notEqual(a.sourceReceipt.decodedTextSha256,b.sourceReceipt.decodedTextSha256);assert.equal(a.sourceReceipt.normalizedBaseSha256,b.sourceReceipt.normalizedBaseSha256);assert.notEqual(a.sourceReceipt.normalizedBaseSha256,c.sourceReceipt.normalizedBaseSha256);
});
test("invalid clocks and malformed payload fail closed",()=>{
 for(const [text,begin,end] of [[raw,at,at-1],[raw,at,at+6501],["{}",at,at],["[{},[]]",at,at],["bad",at,at],[raw,NaN,at]])assert.equal(buildEyeMarketSourceReport(text,begin,end),null);
});
test("receipt shape rejects rights escalation and mismatched sample or clock; old report remains compatible",()=>{
 const r=buildEyeMarketSourceReport(raw,at,at);for(const patch of [{rightsStatus:"APPROVED"},{providerAttested:true},{selectedCount:1},{receivedAt:at-1},{receiptSha256:"bad"}])assert.equal(parseVerifiedEyeMarketReport({...r,sourceReceipt:{...r.sourceReceipt,...patch}},at),null);
 const {sourceReceipt,...old}=r;assert.equal(parseVerifiedEyeMarketReport(old,at),old);
});
test("later volatility enrichment and last-good fallback do not relabel source receipt",()=>{
 const r=buildEyeMarketSourceReport(raw,at,at),enriched={...r,markets:r.markets.map(m=>({...m,realizedVol24hPct:3,volObservedAt:at+1000}))};assert.equal(parseVerifiedEyeMarketReport(enriched,at+1000),enriched);assert.equal(enriched.sourceReceipt.receivedAt,at);const cached={...r,status:"PARTIAL",upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"};assert.equal(parseVerifiedEyeMarketReport(cached,at+1000),cached);assert.equal(atlasSentinelCoverage(cached,"ready",at+1000).coverage,null);
});
