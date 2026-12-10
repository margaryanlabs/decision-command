import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildEyeVolatilityReceipt} from "../src/domain/eye-volatility-source-receipt.server.ts";
import {buildEyeMarketSourceReport} from "../src/domain/eye-market-source-receipt.server.ts";
import {parseVerifiedEyeMarketReport} from "../src/domain/eye-lite-market.ts";
const H=3600000,now=Math.floor(1796688000000/H)*H;
const bars=Array.from({length:26},(_,i)=>({t:now-(25-i)*H,T:now-(24-i)*H-1,c:100+i,s:"BTC",i:"1h"}));
const make=(rows=bars)=>buildEyeVolatilityReceipt(JSON.stringify(rows),"BTC",now,now+500);
const hash=x=>createHash("sha256").update(x).digest("hex");
test("actual closed window digest and 24 log returns; open candle excluded",()=>{
 const r=make();assert.equal(r.firstCloseAt,now-24*H-1);assert.equal(r.lastCloseAt,now-1);assert.equal(r.returnCount,24);assert.equal(r.receivedAt,now+500);assert.equal(r.decodedTextSha256,hash(JSON.stringify(bars)));assert.equal(r.windowSha256,hash(JSON.stringify(bars.slice(0,25).map(x=>[x.t,x.T,x.c]))));
 const expected=100*Math.sqrt(bars.slice(1,25).reduce((sum,x,i)=>sum+Math.log(x.c/bars[i].c)**2,0));assert.equal(r.value,expected);assert.equal(r.rightsStatus,"UNREVIEWED");assert.equal(r.providerAttested,false);const {receiptSha256,...body}=r;assert.equal(receiptSha256,hash(JSON.stringify(body)));
 const changed=make(bars.map((x,i)=>i===25?{...x,c:999}:x));assert.equal(changed.value,r.value);assert.equal(changed.windowSha256,r.windowSha256);assert.notEqual(changed.decodedTextSha256,r.decodedTextSha256);
});
test("reject duplicate, missing, malformed, wrong symbol and future bars",()=>{
 for(const rows of [bars.slice(1),[...bars,bars[0]],bars.filter((_,i)=>i!==10),bars.map((x,i)=>i===2?{...x,c:" "}:x),bars.map((x,i)=>i===2?{...x,s:"ETH"}:x),bars.map((x,i)=>i===2?{...x,i:"5m"}:x),bars.map((x,i)=>i===2?{...x,T:x.T+1}:x),[...bars,{t:now+H,T:now+2*H-1,c:1}]])assert.equal(make(rows),null);
 assert.equal(buildEyeVolatilityReceipt(JSON.stringify(bars),"BTC",now,now+6501),null);
});
test("zero measured volatility remains a valid observation",()=>{const r=make(bars.map(x=>({...x,c:100})));assert.equal(r.value,0);});
test("shared parser binds receipt to symbol, result and receipt clock; legacy remains compatible",()=>{
 const base=buildEyeMarketSourceReport(JSON.stringify([{universe:[{name:"BTC"}]},[{markPx:100,prevDayPx:90,dayNtlVlm:100,openInterest:1,funding:0}]]),now,now),v=make();
 const report=patch=>({...base,markets:[{...base.markets[0],realizedVol24hPct:v.value,volObservedAt:v.receivedAt,...patch}]});
 assert.ok(parseVerifiedEyeMarketReport(report({volatilityReceipt:v}),now+500));assert.ok(parseVerifiedEyeMarketReport(report({}),now+500));
 for(const patch of [{symbol:"ETH"},{value:v.value+1},{receivedAt:now},{lastCloseAt:now+H-1},{rightsStatus:"APPROVED"},{returnCount:23}])assert.equal(parseVerifiedEyeMarketReport(report({volatilityReceipt:{...v,...patch}}),now+500),null);
});
