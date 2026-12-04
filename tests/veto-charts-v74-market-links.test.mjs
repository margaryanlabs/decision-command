import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  chartLinkForSavedMarket,chartLinkForSavedWatch,readRequestedChartMarket,
  readRequestedChartInterval,verifyRequestedChartMarket,
  chartLinkForMarketContext,requestsChartComparison,
} from "../src/domain/veto-charts-v74-market-links.ts";
import {FALLBACK_MARKETS} from "../src/domain/veto-market-catalog.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("only canonical DB-compatible saved markets produce links",()=>{
  assert.equal(chartLinkForSavedMarket("BTC"),"/veto-charts?market=BTC");
  assert.equal(chartLinkForSavedMarket("SOL"),"/veto-charts?market=SOL");
  assert.equal(chartLinkForSavedMarket("@27"),null);
  assert.equal(chartLinkForSavedMarket("BTC/USDC"),null);
  assert.equal(chartLinkForSavedMarket("BTC?market=ETH"),null);
  assert.equal(chartLinkForSavedMarket("../BTC"),null);
  assert.equal(chartLinkForSavedMarket("".padEnd(25,"X")),null);
});

test("duplicated, oversized and malformed market deep-links fail closed",()=>{
  assert.equal(readRequestedChartMarket("?market=ETH"),"ETH");
  assert.equal(readRequestedChartMarket("?layout=dock&market=BTC"),"BTC");
  assert.equal(readRequestedChartMarket("?market=BTC&market=ETH"),null);
  assert.equal(readRequestedChartMarket("?market=btc"),"btc");
  assert.equal(verifyRequestedChartMarket("btc", FALLBACK_MARKETS, true, true), null);
  assert.equal(readRequestedChartMarket("?market=%2e%2e%2fadmin"),null);
  assert.equal(readRequestedChartMarket("?market=BTC%3Ftf%3D1h"),null);
  assert.equal(readRequestedChartMarket("?market=BTC&bad="+"x".repeat(270)),null);
  assert.equal(readRequestedChartMarket("?layout=dock"),null);
});

test("selection is impossible without live exchange catalog verification",()=>{
  assert.equal(verifyRequestedChartMarket("BTC",FALLBACK_MARKETS,false,false),null);
  assert.equal(verifyRequestedChartMarket("BTC",FALLBACK_MARKETS,true,false),"BTC");
  assert.equal(verifyRequestedChartMarket("SHIB",FALLBACK_MARKETS,true,true),null);
  const spot={coin:"DOGE",base:"DOGE",quote:"USDC",kind:"spot",
    venue:"Hyperliquid",label:"DOGE / USDC"};
  assert.equal(verifyRequestedChartMarket("DOGE",[spot],true,false),null);
  assert.equal(verifyRequestedChartMarket("DOGE",[spot],false,true),"DOGE");
  assert.equal(verifyRequestedChartMarket("DOGE",[spot],false,false),null);
});

test("account links and terminal honor the verified selection contract",()=>{
  const account=read("src/components/charts/veto-charts-account.tsx");
  const chart=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(account,/href=\{chartLinkForSavedMarket\(x\)!\}/);
  assert.match(chart,/readRequestedChartMarket\(window.location.search\)/);
  assert.match(chart,/verifyRequestedChartMarket\(requestedSavedMarket,markets,perpOk,spotOk,binanceSpotOk,binanceUsdmOk\)/);
  assert.match(chart,/setSavedMarketLinkError\(true\)/);
  assert.match(chart,/setRequestedSavedMarket\(null\)/);
  assert.match(chart,/v74-market-link-note/);
});

test("source links preserve exact spot, HIP-3 and Binance identities for catalog validation",()=>{
  assert.equal(chartLinkForMarketContext("ETH","1h","changes"),"/veto-charts?market=ETH&interval=1h&view=changes");
  for(const coin of ["@27","xyz:NVDA","BINANCE:USDM:ETHUSDT","PURR/USDC"]){
    const path=chartLinkForMarketContext(coin,"4h");
    assert.equal(readRequestedChartMarket(new URL(path,"https://veto.local").search),coin);
  }
  const binance={coin:"BINANCE:USDM:ETHUSDT",base:"ETH",quote:"USDT",kind:"perp",
    venue:"Binance",binanceMarket:"usdm",binanceSymbol:"ETHUSDT",label:"ETHUSDT"};
  assert.equal(verifyRequestedChartMarket(binance.coin,[binance],true,true,true,false),null);
  assert.equal(verifyRequestedChartMarket(binance.coin,[binance],false,false,false,true),binance.coin);
  assert.equal(chartLinkForMarketContext("https://invalid.test","1h"),null);
  assert.equal(chartLinkForMarketContext("ETH","3h"),null);
  assert.equal(requestsChartComparison("?market=ETH&view=changes"),true);
  assert.equal(requestsChartComparison("?view=changes&view=ask"),false);
});

test("V127 Watch market links preserve exact validated bar interval, not arbitrary URL",()=>{
 assert.equal(chartLinkForSavedWatch("BTC","4h"),"/veto-charts?market=BTC&interval=4h");
 assert.equal(chartLinkForSavedWatch("ETH","15m"),"/veto-charts?market=ETH&interval=15m");
 for(const bad of ["4H","2h","4h&market=SOL","../4h","","15m#foo"])
   assert.equal(chartLinkForSavedWatch("BTC",bad),null);
 assert.equal(chartLinkForSavedWatch("BTC/USDC","4h"),null);
 assert.equal(readRequestedChartInterval("?market=BTC&interval=4h"),"4h");
 assert.equal(readRequestedChartInterval("?market=BTC&interval=15m"),"15m");
 assert.equal(readRequestedChartInterval("?market=BTC&interval=4h&interval=1h"),null);
 assert.equal(readRequestedChartInterval("?market=BTC&interval=4H"),null);
 assert.equal(readRequestedChartInterval("?market=BTC&interval=4h&extra="+"z".repeat(250)),null);
 assert.equal(readRequestedChartInterval("?market=BTC"),null);
 const account=read("src/components/charts/veto-charts-v127-watch-center.tsx");
 const chart=read("src/components/charts/veto-charts-experience.tsx");
 assert.match(account,/chartLinkForSavedWatch\(w.symbol,w.interval\)/);
 assert.match(chart,/if\(requestedSavedInterval\)setIntervalValue\(requestedSavedInterval\)/);
});
