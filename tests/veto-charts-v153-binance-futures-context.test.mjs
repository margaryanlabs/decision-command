import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  BINANCE_CONTEXT_MAX_AGE_MS,
  parseBinancePremium, parseBinanceOpenInterest, parseBinanceDepth,
  fetchBinanceFuturesContext,
} from "../src/data/market/binance-futures-context.ts";

const ok = body => new Response(JSON.stringify(body), {
  status:200, headers:{"Content-Type":"application/json"},
});
const now = Date.now();
const premium = {
  symbol:"BTCUSDT", markPrice:"105000.3", indexPrice:"104997.2",
  lastFundingRate:"-0.00004213", nextFundingTime:now+3_600_000, time:now-1_000,
};
const interest = { symbol:"BTCUSDT", openInterest:"12456.789", time:now-1_000 };
const depth = {
  lastUpdateId:12340, E:now-1_000, T:now-1_000,
  bids:[["105000.0","1.5"],["104999.0","2.0"]],
  asks:[["105002.0","1.0"],["105003.0","4.0"]],
};

test("funding context uses explicit Binance mark/index, signed displayed rate and source time", () => {
  const x = parseBinancePremium(premium, "BTCUSDT", now);
  assert.equal(x.state,"VERIFIED");
  assert.equal(x.observedAt, premium.time);
  assert.equal(x.data?.markPrice,105000.3);
  assert.equal(x.data?.indexPrice,104997.2);
  assert.equal(x.data?.displayedFundingRate,-0.00004213);
  assert.equal(x.data?.nextFundingTime,premium.nextFundingTime);
  for(const p of [
    {...premium,symbol:"ETHUSDT"},
    {...premium,time:now-BINANCE_CONTEXT_MAX_AGE_MS-1},
    {...premium,time:now+5_001},
    {...premium,markPrice:""},
    {...premium,indexPrice:"NaN"},
    {...premium,lastFundingRate:"Infinity"},
    {...premium,lastFundingRate:0.0001},
    {...premium,nextFundingTime:premium.time-1},
    {...premium,nextFundingTime:premium.time+49*3_600_000},
  ]) assert.equal(parseBinancePremium(p,"BTCUSDT",now).state,"UNAVAILABLE");
});

test("open interest retains Binance exchange quantity, never fabricates USD value", () => {
  const x = parseBinanceOpenInterest(interest,"BTCUSDT",now);
  assert.equal(x.state,"VERIFIED");
  assert.equal(x.data?.openInterestUnits,12456.789);
  for(const p of [
    {...interest,openInterest:null},
    {...interest,openInterest:""},
    {...interest,openInterest:"-1"},
    {...interest,symbol:"ETHUSDT"},
    {...interest,time:now-BINANCE_CONTEXT_MAX_AGE_MS-1},
  ]) assert.equal(parseBinanceOpenInterest(p,"BTCUSDT",now).state,"UNAVAILABLE");
});

test("book snapshot only accepts fresh, ordered, uncrossed limited L2 levels", () => {
  const b=parseBinanceDepth(depth,now);
  assert.equal(b.state,"VERIFIED");
  assert.equal(b.data?.bestBid,105000);
  assert.equal(b.data?.bestAsk,105002);
  assert.ok(b.data?.spreadBps>0);
  assert.ok(b.data?.bidDepthQuote>0);
  assert.ok(b.data?.askDepthQuote>0);
  assert.ok(b.data?.imbalance<1 && b.data?.imbalance>-1);
  assert.equal(b.data?.lastUpdateId,12340);
  const broken=[
    {...depth,asks:[["104999","1"]]},
    {...depth,asks:[["105002","1"],["105001","1"]]},
    {...depth,bids:[["105000","1"],["105001","1"]]},
    {...depth,bids:[["105000","0"]]},
    {...depth,bids:[["abc","1"]]},
    {...depth,lastUpdateId:0},
    {...depth,T:now-BINANCE_CONTEXT_MAX_AGE_MS-1},
    {...depth,asks:[]},
    {...depth,bids:Array.from({length:21},(_,i)=>[String(105000-i),"1"])},
    {...depth,asks:[["105002",null]]},
  ];
  for(const p of broken)assert.equal(parseBinanceDepth(p,now).state,"UNAVAILABLE");
});

test("only exact BINANCE:USDM keys can start futures context requests", async () => {
  const old=globalThis.fetch;
  let count=0;
  try{
    globalThis.fetch=async()=>{count++;throw Error("Should never fetch");};
    for(const id of ["BTC","xyz:NVDA","BINANCE:SPOT:BTCUSDT",
      "BINANCE:USDM:../BTC","BINANCE:USDM:BTC/USDT"]) {
      await assert.rejects(()=>fetchBinanceFuturesContext(id),/BINANCE_CONTEXT_USDM_ONLY/);
    }
    assert.equal(count,0);
  }finally{globalThis.fetch=old;}
});

test("three source contexts stay independently verifiable and never borrow missing data", async () => {
  const old=globalThis.fetch;
  const urls=[];
  try{
    globalThis.fetch=async url=>{
      urls.push(String(url));
      if(url.includes("/premiumIndex?"))return ok({...premium,time:Date.now()-200,nextFundingTime:Date.now()+3_600_000});
      if(url.includes("/openInterest?"))return ok({...interest,time:Date.now()-200});
      if(url.includes("/depth?"))return ok({...depth,T:Date.now()-200,E:Date.now()-200});
      throw Error("Unexpected "+url);
    };
    const result=await fetchBinanceFuturesContext("BINANCE:USDM:BTCUSDT");
    assert.equal(result.instrumentId,"BINANCE:USDM:BTCUSDT");
    assert.equal(result.symbol,"BTCUSDT");
    assert.ok(urls.every(u=>u.startsWith("https://fapi.binance.com/fapi/v1/")));
    assert.ok(urls.every(u=>u.includes("symbol=BTCUSDT")));
    assert.ok(urls.some(u=>u.includes("/depth?")&&u.includes("limit=20")));
    assert.equal(result.premium.state,"VERIFIED");
    assert.equal(result.openInterest.state,"VERIFIED");
    assert.equal(result.depth.state,"VERIFIED");

    globalThis.fetch=async url=>{
      if(String(url).includes("/premiumIndex?")) return ok({...premium,time:Date.now()-200,nextFundingTime:Date.now()+3_600_000});
      return new Response("unavailable",{status:503});
    };
    const partial=await fetchBinanceFuturesContext("BINANCE:USDM:BTCUSDT");
    assert.equal(partial.premium.state,"VERIFIED");
    assert.equal(partial.openInterest.state,"UNAVAILABLE");
    assert.equal(partial.depth.state,"UNAVAILABLE");
    assert.equal(partial.openInterest.data,null);
    assert.equal(partial.depth.data,null);
  }finally{globalThis.fetch=old;}
});

test("aborted context request cannot return a verified three-source snapshot", async () => {
  const old=globalThis.fetch;
  try{
    globalThis.fetch=async()=>ok({...premium,time:Date.now()-100,nextFundingTime:Date.now()+3_600_000});
    const ac=new AbortController();ac.abort();
    await assert.rejects(
      ()=>fetchBinanceFuturesContext("BINANCE:USDM:BTCUSDT",ac.signal),
      /BINANCE_CONTEXT_ABORTED/,
    );
  }finally{globalThis.fetch=old;}
});

test("VETO Charts uses context only on verified, enabled Binance USD-M while paper remains closed", () => {
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  const context=read("src/components/charts/veto-binance-futures-context.tsx");
  const style=read("src/components/charts/veto-binance-futures-context.css");
  assert.match(experience,/selectedVerifiedMarket\?\.binanceMarket === "usdm"/);
  assert.match(experience,/enabled=\{!replay && !!selectedVerifiedMarket\}/);
  assert.match(experience,/!researchOnlySelected && <VetoChartsV137DecisionHud/);
  assert.match(experience,/autoTradeOpen && !researchOnlySelected/);
  assert.match(context,/45_000/);
  assert.match(context,/document\.visibilityState === "hidden"/);
  assert.match(context,/request\.abort\(\)/);
  assert.match(context,/no.*settled payment|not a settled payment/);
  assert.match(style,/var\(--v19-panel\)/);
});
