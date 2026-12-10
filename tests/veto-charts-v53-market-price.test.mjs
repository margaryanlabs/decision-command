import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fetchChartMidQuote } from "../src/data/market/market-intelligence.ts";

const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const oldFetch = globalThis.fetch;
function mock(payload, status = 200) {
  let request;
  globalThis.fetch = async (_, options) => {
    request = JSON.parse(options.body);
    return {ok:status===200,status,json:async()=>payload};
  };
  return ()=>request;
}
test.after(()=>{globalThis.fetch=oldFetch});

test("Hyperliquid allMids quote comes from the exact venue symbol",async()=>{
  const sent=mock({BTC:"2222.50",ETH:"2540.4","@107":"34.50"});
  assert.equal(await fetchChartMidQuote("ETH"),2540.4);
  assert.deepEqual(sent(),{type:"allMids"});
  assert.equal(await fetchChartMidQuote("@107"),34.5,"spot uses @index, never perp");
  assert.equal(await fetchChartMidQuote("BTC"),2222.5);
});

test("missing, malformed and zero-price mids fail closed",async()=>{
  for(const payload of [{ETH:"1"}, {BTC:0}, {BTC:"-10"}, {BTC:"Infinity"},
    {BTC:"0"}, {BTC:null}, {BTC:"1x"}, [], null]){
    mock(payload);
    await assert.rejects(()=>fetchChartMidQuote("BTC"));
  }
  mock({BTC:"3000"},503);
  await assert.rejects(()=>fetchChartMidQuote("BTC"));
  mock(Object.create(null));
  await assert.rejects(()=>fetchChartMidQuote("constructor"),
    "must never read inherited prototype fields");
  await assert.rejects(()=>fetchChartMidQuote("BTC/USDC\n"));
});

test("price polling does not mutate closed-candle analysis, replay or selected asset",()=>{
  const quote=read("src/components/charts/veto-live-mid-quote.tsx");
  const header=read("src/components/charts/veto-terminal-v18.tsx");
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(quote,/const INTERVAL_MS = 8_000/);
  assert.match(quote,/const REQUEST_LIMIT_MS = 6_000/);
  assert.match(quote,/fetchChartMidQuote\(symbol, request.signal\)/);
  assert.match(quote,/document\.visibilityState === "hidden" \|\| !navigator\.onLine/);
  assert.match(quote,/setQuote\(null\)/);
  assert.match(quote,/old\.value === value/);
  assert.match(quote,/v53-price-digits/);
  assert.match(quote,/v53-price-arrow/);
  assert.match(quote,/data-v53-quote-kind/);
  assert.match(experience,/useChartMidQuote\(symbol, !extendedResearch && !replay && selectedIdentityReady && !binanceSelected\)/);
  const gate=experience.match(/useChartMidQuote\(symbol, ([^\n]+)\);/)?.[1];
  assert.ok(gate);
  const enabled=new Function("extendedResearch","replay","selectedIdentityReady","binanceSelected","return Boolean("+gate+")");
  for(const research of [null,"1W"])for(const replay of [false,true])for(const ready of [false,true])for(const binance of [false,true]){
    assert.equal(enabled(research,replay,ready,binance),!research&&!replay&&ready&&!binance);
  }
  assert.match(header,/mid=\{liveMid\}/);
  assert.match(experience,/liveMidPrice=\{liveMid\?\.value \?\? null\}/);
  assert.match(quote,/sourceState === "ready" && closedPrice/);
  assert.match(header,/resolveVerifiedSelectedMarket\(\s*symbol, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,/);
  assert.match(header,/closedPrice=\{result\.latestPrice\} closedAt=\{result\.lastCloseTime\}/);
  assert.match(experience,/fetchCandles\(symbol, interval, 240, requestController\.signal\)/);
});

test("trade guide shows causal scenario conditions and no fake stop-loss or BUY orders",()=>{
  const header=read("src/components/charts/veto-charts-trade-guide.tsx");
  const panel=read("src/components/charts/veto-charts-context-panel.tsx");
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  const css=read("src/components/charts/veto-charts-v53-mid-guide.css");
  assert.match(header,/data-v53-trade-guide/);
  assert.match(header,/now\.state !== "LIVE" \|\| !nearest/);
  assert.match(header,/два будущих последовательных закрытия свечей/);
  assert.match(header,/Размер позиции = риск в деньгах/);
  assert.match(header,/Учтите комиссии, проскальзывание и плечо/);
  assert.match(header,/onClick=\{onScenarios\}/);
  assert.match(panel, /<VetoChartsTradeGuide ru=\{ru\} now=\{tradeNow\}/);
  assert.match(experience, /tradeNow=\{marketRead\}/);
  assert.doesNotMatch(read("src/components/charts/veto-terminal-v18.tsx"),/data-v53-trade-guide/,
    "Trade plan must not hide underneath the opened mobile Overview dialog");
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(experience,/import "\.\/veto-charts-v53-mid-guide\.css"/);
  assert.doesNotMatch(header, /onClick=\{.*(placeOrder|tradeMarket)|guaranteedProfit|autoTrade/);
});
