import assert from "node:assert/strict";
import test from "node:test";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {
  AF02_PROTOCOL,AF02_CANDLE_LIMIT,
  parseHyperliquidResearchCandles,fetchHeadlessResearchHistory,
  executeHeadlessResearch,makeHeadlessResearchSummary,
} from "../scripts/alpha-factory-runner.mjs";
const HOUR=3_600_000;
const now=Date.UTC(2026,9,10,12,0);
function candles({n=480,first=now-481*HOUR}={}){
  let price=30_000;
  return Array.from({length:n},(_,i)=>{
    price*=1+Math.sin(i*.19)*.003+Math.cos(i*.29)*.002;
    const t=first+i*HOUR;
    return {t,T:t+HOUR-1,o:String(price*.999),h:String(price*1.003),
      l:String(price*.997),c:String(price),v:"2500",n:42};
  });
}
const fetcherFrom=(raw,seen)=>(url,request)=>{
  assert.equal(url,"https://api.hyperliquid.xyz/info");
  assert.equal(request.method,"POST");
  const body=JSON.parse(request.body);
  seen.push(body.req.coin);
  assert.equal(body.type,"candleSnapshot");
  assert.equal(body.req.interval,"1h");
  return Promise.resolve({ok:true,json:async()=>raw});
};
test("public candle ingress rejects nonnumeric/missing/oversized and fake pages",()=>{
  assert.throws(()=>parseHyperliquidResearchCandles({}),/INVALID_PUBLIC_CANDLE_WINDOW/);
  assert.throws(()=>parseHyperliquidResearchCandles(candles({n:AF02_CANDLE_LIMIT+1})),/INVALID_PUBLIC_CANDLE_WINDOW/);
  assert.throws(()=>parseHyperliquidResearchCandles(candles().map((x,i)=>i===10?{...x,c:"NaN"}:x)),/INVALID_PUBLIC_CANDLE_FIELD_c/);
  assert.throws(()=>parseHyperliquidResearchCandles(candles().map((x,i)=>i===11?{...x,c:null}:x)),/INVALID_PUBLIC_CANDLE_FIELD_c/);
});
test("headless fetcher produces actual normalized closed 1h observations and rejects gaps",async()=>{
  const seen=[];
  const series=await fetchHeadlessResearchHistory("BTC",{now,fetcher:fetcherFrom(candles(),seen)});
  assert.deepEqual(seen,["BTC"]);
  assert.equal(series.instrument,"BTC");
  assert.equal(series.kind,"venue");
  assert.equal(series.venue,"Hyperliquid");
  assert.equal(series.bars,480);
  assert.equal(series.lastClosedAt,now-HOUR);
  const rows=candles();
  rows.splice(10,1);
  await assert.rejects(()=>fetchHeadlessResearchHistory("BTC",{now,fetcher:fetcherFrom(rows,[])}),/Missing, duplicated|Unexpected candle interval/);
  await assert.rejects(()=>fetchHeadlessResearchHistory("DOGE",{now,fetcher:fetcherFrom(candles(),[])}),/UNSUPPORTED_RESEARCH_COIN/);
});
test("headless runner writes source-inclusive immutable dossiers and no trader privilege",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"veto-af02-"));
  const source=(coin,o)=>fetchHeadlessResearchHistory(coin,{now:o.now,fetcher:fetcherFrom(candles(),[])});
  try{
    const summary=await executeHeadlessResearch({fetcher:source,outputDir:dir,now:()=>now,revision:"a".repeat(40)});
    assert.equal(summary.protocol,AF02_PROTOCOL);
    assert.equal(summary.jobStatus,"COMPLETE_UNVERIFIED");
    assert.equal(summary.successfulAssets,3);
    assert.equal(summary.scientificValidated,false);
    assert.equal(summary.promotionAuthorized,false);
    assert.equal(summary.tradingEnabled,false);
    const p=JSON.parse(await readFile(join(dir,"af02-evidence.json"),"utf8"));
    assert.equal(p.validatedAlpha,false);
    assert.equal(p.paperTradingConnected,false);
    assert.equal(p.runs.length,3);
    assert.equal(p.runs[0].observedSource.rows.length,480);
    const report=await readFile(join(dir,"af02-report.md"),"utf8");
    assert.match(report,/not validated alpha/);
    assert.doesNotMatch(report,/guaranteed profit/i);
  } finally {await rm(dir,{recursive:true,force:true})}
});
test("failed asset cannot be turned into success or fake research",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"veto-af02-partial-"));
  try{
    const summary=await executeHeadlessResearch({
      fetcher:async(coin,opts)=>{
        if(coin==="ETH")throw Error("Public source 429");
        return fetchHeadlessResearchHistory(coin,{now:opts.now,fetcher:fetcherFrom(candles(),[])});
      },outputDir:dir,now:()=>now,
    });
    assert.equal(summary.jobStatus,"PARTIAL_OR_SOURCE_FAILURE");
    assert.equal(summary.failedAssets,1);
    assert.equal(summary.rows[1].scientificAuthority,"NOT_VALIDATED");
    assert.equal(summary.rows[1].status,"SOURCE_UNAVAILABLE");
    assert.equal(makeHeadlessResearchSummary({
      ...{source:"PUBLIC_PERPETUAL_CANDLES_UNATTESTED",venue:"Hyperliquid",startedAt:new Date(now).toISOString(),finishedAt:new Date(now).toISOString(),feeBps:10},
      runs: [{symbol:"BTC",status:"SOURCE_UNAVAILABLE",reason:"blocked"}],
    }).complete,false);
  }finally{await rm(dir,{recursive:true,force:true})}
});
