import assert from "node:assert/strict";
import test from "node:test";
import {planBinanceHourlyRequests,parseBinanceKlinePage,fetchBinanceAcademyHistory,LONG_HISTORY_HOURS} from "../src/data/market/academy-binance-history.ts";
import {EDUCATION_HOUR_MS as H,MarketHistoryError} from "../src/domain/education/market-history-normalization.ts";
import {runWalkForwardResearch} from "../src/domain/education/research-lab.ts";

const NOW=Date.UTC(2026,9,9,13,40);
const build=(time)=>{
  const base=100+time/H%300;
  return [time,String(base),String(base+3),String(base-3),String(base+1),
    "92.3",time+H-1,"10000",123,"0","0","0"];
};
test("6 months are exactly 4320 hours over 5 bounded public REST requests",()=>{
  const plan=planBinanceHourlyRequests(NOW,"BTC");
  assert.equal(plan.requests.length,5);
  assert.equal(plan.requests.reduce((s,x)=>s+x.count,0),LONG_HISTORY_HOURS);
  assert.deepEqual(plan.requests.map(x=>x.count),[1000,1000,1000,1000,320]);
  assert.ok(plan.requests.every(x=>x.url.startsWith("https://fapi.binance.com/fapi/v1/klines?")));
  for(const p of plan.requests){
    const u=new URL(p.url);
    assert.equal(u.searchParams.get("symbol"),"BTCUSDT");
    assert.equal(u.searchParams.get("interval"),"1h");
    assert.equal(Number(u.searchParams.get("startTime")),p.start);
    assert.equal(Number(u.searchParams.get("limit")),p.count);
    assert.equal(Number(u.searchParams.get("endTime")),plan.endExclusive-1);
  }
});
test("parses numeric Binance tuples but rejects incomplete/malformed fields",()=>{
  const p=planBinanceHourlyRequests(NOW,"SOL");
  const good=parseBinanceKlinePage([build(p.start)]);
  assert.equal(good[0].closeTime,p.start+H-1);
  assert.equal(good[0].trades,123);
  assert.throws(()=>parseBinanceKlinePage([{not:"a candle"}]),MarketHistoryError);
  assert.throws(()=>parseBinanceKlinePage([[1,"nan","2","3","4","5",2,9,1]]),MarketHistoryError);
});
test("pagination supplies actual public-derived prices to research with no alpha claim",async()=>{
  const original=globalThis.fetch;
  const seen=[];
  try{
    globalThis.fetch=async url=>{
      const u=new URL(String(url)),start=Number(u.searchParams.get("startTime"));
      const n=Number(u.searchParams.get("limit"));
      seen.push([start,n]);
      return Response.json(Array.from({length:n},(_,i)=>build(start+i*H)));
    };
    const series=await fetchBinanceAcademyHistory("ETH",undefined,NOW);
    assert.equal(series.venue,"Binance USDⓈ-M");
    assert.equal(series.instrument,"ETH");
    assert.equal(series.kind,"venue");
    assert.equal(series.contract,"perpetual");
    assert.equal(series.bars,4320);
    assert.equal(series.rows[0].close,build(planBinanceHourlyRequests(NOW,"ETH").start)[4]*1);
    assert.equal(series.lastClosedAt,planBinanceHourlyRequests(NOW,"ETH").endExclusive);
    assert.equal(seen.length,5);
    const report=runWalkForwardResearch(series,10);
    assert.equal(report.verdict,"NOT_STATISTICALLY_VALIDATED");
    assert.equal(report.folds.length,12);
  }finally{globalThis.fetch=original;}
});
test("reject gaps in paginated venue response rather than silently interpolating",async()=>{
  const original=globalThis.fetch;
  try{
    let calls=0;
    globalThis.fetch=async url=>{
      const u=new URL(String(url)),start=Number(u.searchParams.get("startTime"));
      const n=Number(u.searchParams.get("limit"));
      calls++;
      return Response.json(Array.from({length:n},(_,i)=>build(start+(i+(calls===2&&i===0?1:0))*H)));
    };
    await assert.rejects(()=>fetchBinanceAcademyHistory("BTC",undefined,NOW),/Out-of-order|Missing/);
  }finally{globalThis.fetch=original;}
});
test("reject partial history on rate limits, restricted provider and malformed response",async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async()=>({ok:false,status:429});
    await assert.rejects(()=>fetchBinanceAcademyHistory("BTC",undefined,NOW),/HTTP 429/);
    globalThis.fetch=async()=>Response.json([]);
    await assert.rejects(()=>fetchBinanceAcademyHistory("BTC",undefined,NOW),/Missing or incomplete/);
    globalThis.fetch=async()=>{throw Error("network");};
    await assert.rejects(()=>fetchBinanceAcademyHistory("BTC",undefined,NOW),/unavailable/);
  }finally{globalThis.fetch=original;}
});
test("unsupported coin, invalid planner clock and cancelled request do not attempt network",async()=>{
  assert.throws(()=>planBinanceHourlyRequests(NOW,"DOGE"),MarketHistoryError);
  assert.throws(()=>planBinanceHourlyRequests(NaN,"BTC"),MarketHistoryError);
  const ctl=new AbortController();ctl.abort();
  await assert.rejects(()=>fetchBinanceAcademyHistory("SOL",ctl.signal,NOW),/cancelled/);
});
