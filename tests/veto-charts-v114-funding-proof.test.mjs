import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fetchHyperliquidFundingHistory} from "../src/data/market/hyperliquid-funding-history.ts";
import {validateStrategies,verifyFundingCoverage,VALIDATION_COST_PRESETS}
 from "../src/domain/veto-charts-v113-validation.ts";
const H=3600000,S=4*H,DAY=24*H,START=Date.UTC(2026,0,1);
function bars(n=480){
 return Array.from({length:n},(_,i)=>{
  const open=100*(1+i*.0003),close=open*1.0001;
  return {openTime:START+i*S,closeTime:START+(i+1)*S-1,
   open,close,high:close*1.002,low:open*.998,volume:55+i,trades:18+i};
 });
}
function observations(list,rate){
 const from=list[240].openTime,to=Math.floor(list.at(-1).closeTime/H)*H;
 return Array.from({length:Math.floor((to-from)/H)},(_,i)=>({time:from+(i+1)*H,rate}));
}
test("V114 two-page funding ingestion is bounded, ordered, and read only",async()=>{
 const previous=globalThis.fetch;
 const upper=Math.floor(Date.now()/H)*H-10*H,from=upper-502*H;
 const seen=[];
 globalThis.fetch=async(_url,opts)=>{
  const req=JSON.parse(opts.body);
  assert.equal(req.type,"fundingHistory");
  assert.equal(req.coin,"BTC");
  seen.push(req.startTime);
  const count=Math.min(500,Math.floor((req.endTime-req.startTime)/H)+1);
  const rows=Array.from({length:count},(_,i)=>({
   coin:"BTC",time:req.startTime+i*H,fundingRate:"0.00012",premium:"0",
  }));
  return {ok:true,status:200,json:async()=>rows};
 };
 try{
  const rates=await fetchHyperliquidFundingHistory("BTC",from,upper);
  assert.equal(rates.length,502);
  assert.equal(seen.length,2);
  assert.equal(rates[0].time,from+H);
  assert.equal(rates.at(-1).time,upper);
 }finally{globalThis.fetch=previous;}
});
test("V114 rejects missing and wrong-coin funding without zero-filling",async()=>{
 const previous=globalThis.fetch;
 const upper=Math.floor(Date.now()/H)*H-10*H,from=upper-4*H;
 globalThis.fetch=async()=>({ok:true,status:200,json:async()=>[
  {coin:"BTC",time:from+H,fundingRate:"0.0001"},
  {coin:"BTC",time:from+3*H,fundingRate:"0.0001"},
 ]});
 try{await assert.rejects(fetchHyperliquidFundingHistory("BTC",from,upper),/FUNDING_SOURCE_GAP/);}
 finally{globalThis.fetch=previous;}
 globalThis.fetch=async()=>({ok:true,status:200,json:async()=>[
  {coin:"ETH",time:from+H,fundingRate:"0.0001"},
 ]});
 try{await assert.rejects(fetchHyperliquidFundingHistory("BTC",from,upper),/INVALID_FUNDING_SOURCE/);}
 finally{globalThis.fetch=previous;}
});
test("V114 validation requires all hourly rates across research horizon",()=>{
 const list=bars(),funding=observations(list,.0001);
 assert.equal(verifyFundingCoverage(funding,list[240].openTime,list.at(-1).closeTime).valid,true);
 assert.equal(verifyFundingCoverage(funding.slice(1),list[240].openTime,list.at(-1).closeTime).valid,false);
 const bad=validateStrategies(list,{symbol:"BTC",interval:"4h",asOf:list.at(-1).closeTime+1,
  costs:VALIDATION_COST_PRESETS.base,
  funding:{mode:"OBSERVED_RATES",rates:funding.slice(1)}});
 assert.equal(bad.status,"INVALID_FUNDING");
 assert.deepEqual(bad.results,[]);
 assert.equal(bad.eligibleForLive,false);
});
test("V114 historical rates have signed charges and credits, but remain ESTIMATES",()=>{
 const list=bars();
 const common={symbol:"BTC",interval:"4h",asOf:list.at(-1).closeTime+1,
  costs:VALIDATION_COST_PRESETS.base};
 const positive=validateStrategies(list,{...common,
  funding:{mode:"OBSERVED_RATES",rates:observations(list,.0001)}});
 const negative=validateStrategies(list,{...common,
  funding:{mode:"OBSERVED_RATES",rates:observations(list,-.0001)}});
 assert.equal(positive.status,"RESEARCH_ONLY");
 assert.equal(negative.status,"RESEARCH_ONLY");
 assert.equal(positive.usesRealFunding,false);
 assert.equal(positive.fundingMethod,"OBSERVED_RATE_ESTIMATE");
 assert.ok(positive.fundingRateCount>100);
 const a=positive.results.find(x=>x.strategy==="BUY_HOLD");
 const b=negative.results.find(x=>x.strategy==="BUY_HOLD");
 assert.ok(a&&b);
 assert.ok(a.estimatedFundingUsd>0,"positive hourly rate costs long trader");
 assert.ok(b.estimatedFundingUsd<0,"negative hourly rate credits long trader");
 assert.ok(b.sumNetUsd>a.sumNetUsd);
 assert.equal(positive.eligibleForLive,false);
 assert.equal(negative.independentProof,false);
});
test("V114 provenance desk never equates 4h historical proxies to 1m server Paper",()=>{
 const page=readFileSync(new URL("../src/components/charts/veto-charts-v112-trading-lab.tsx",import.meta.url),"utf8");
 const panel=readFileSync(new URL("../src/components/charts/veto-charts-v113-validation-panel.tsx",import.meta.url),"utf8");
 assert.match(page,/data-v114-forward-evidence/);
 assert.match(page,/Historical test results are tracked separately from Paper Trading observations/);
 assert.match(page,/Review each source of evidence separately\. Paper Trading P&L comes from the simulation ledger/);
 assert.match(page,/Independent verification required · Live Trading disabled/);
 assert.match(page,/Independent validation needs preregistered rules, a complete historical sample and a longer run with fixed parameters/);
 assert.match(panel,/fetchHyperliquidFundingHistory/);
 assert.match(panel,/наблюдённые почасовые ставки|Наблюдённые почасовые ставки/i);
 assert.match(panel,/fundingMethod==="OBSERVED_RATE_ESTIMATE"/);
 assert.doesNotMatch(panel,/sendOrder|privateKey|apiSecret|orderSend/);
});
