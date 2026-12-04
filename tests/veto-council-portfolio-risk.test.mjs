import test from "node:test";
import assert from "node:assert/strict";
import {councilPortfolioRisk} from "../src/domain/veto-council-portfolio-risk.ts";
const now=Date.parse("2026-11-24T12:00:00Z"),day=86400000;
const fixture=(symbol,closes)=>({ok:true,series:{symbol,instrument:{symbol,venue:"Kraken Spot",kind:"crypto_spot",currency:"USD"},assetClass:"crypto",interval:"1day",kind:"OHLC",source:"KRAKEN_PUBLIC",sourceUrl:"https://docs.kraken.com/api/docs/rest-api/get-ohlc-data",retrievedAt:new Date(now-1000).toISOString(),points:closes.map((close,i)=>{const timeMs=Date.parse("2026-11-23T00:00:00Z")-(20-i)*day;return {timeMs,date:new Date(timeMs).toISOString().slice(0,10),close};})}});
const closes=Array.from({length:21},(_,i)=>100+i%3*10);
test("same returns correlate, buy-and-hold drawdown and explicit stress",()=>{
 const r=councilPortfolioRisk(fixture("BTC",closes),fixture("ETH",closes.map(x=>x*2)),"BTC","ETH","kraken",60,now);
 assert.ok(Math.abs(r[0].value-1)<1e-10);
 assert.ok(Math.abs(r[1].value-(100/120-1)*100)<1e-10);
 assert.equal(r[2].value,-16);assert.equal(r[3].value,60);
});
test("reject missing dates, different venue and duplicate assets",()=>{
 const a=fixture("BTC",closes),b=fixture("ETH",closes);b.series.points.splice(4,1);
 assert.ok(councilPortfolioRisk(a,b,"BTC","ETH","kraken",50,now).every(r=>r.status==="UNAVAILABLE"));
 assert.ok(councilPortfolioRisk(a,a,"BTC","BTC","kraken",50,now).every(r=>r.status==="UNAVAILABLE"));
 assert.ok(councilPortfolioRisk(a,fixture("ETH",closes),"BTC","ETH","coinbase",50,now).every(r=>r.status==="UNAVAILABLE"));
});
test("constant returns do not create correlation",()=>{
 const r=councilPortfolioRisk(fixture("BTC",Array(21).fill(100)),fixture("ETH",closes),"BTC","ETH","kraken",50,now);
 assert.equal(r[0].status,"UNAVAILABLE");assert.equal(r[2].value,-15);
});
