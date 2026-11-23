import test from "node:test";
import "./veto-public-venue-candles.test.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ASSETS, ASSET_CATALOG} from "../src/domain/asset-catalog.ts";
import {analyzeMultiAssetSeries,ecbCrossRate,isEcbReferencePair} from "../src/domain/veto-multi-asset-research.ts";
import { matchesResearchAsset, matchesTwelveDataInstrument, researchAssetClass, researchInstrument } from "../src/domain/veto-global-instrument-registry.ts";
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("global research catalog covers Forex, indices, actual shares, ETFs and commodities",()=>{
 const bySymbol=Object.fromEntries(ASSET_CATALOG.map(asset=>[asset.symbol,asset]));
 assert.equal(new Set(ASSET_CATALOG.map(a=>a.symbol)).size,ASSET_CATALOG.length);
 assert.ok(ASSET_CATALOG.length>=85);
 for(const key of ["EURUSD","GBPUSD","USDJPY","AUDUSD","NZDUSD","EURJPY","GBPJPY","USDCHF","USDCAD"]){
   assert.equal(bySymbol[key]?.assetClass,"fx");assert.equal(bySymbol[key]?.coverage,"CONTEXT_ONLY");
   assert.ok(isEcbReferencePair(key));
 }
 for(const key of ["SPX","NDX","DAX","N225","DJI","RUT","FTSE","HSI"])
   assert.equal(bySymbol[key]?.assetClass,"indices");
 for(const key of ["NVDA","AAPL","MSFT","TSLA","AMD","TSM","JPM","XOM"])
   assert.equal(bySymbol[key]?.assetClass,"stocks");
 for(const key of ["SPY","QQQ","DIA","IWM","GLD","TLT"])
   assert.equal(bySymbol[key]?.assetClass,"stocks");
 for(const key of ["XAU","XAG","WTI","BRENT","COPPER"])
   assert.equal(bySymbol[key]?.assetClass,"commodities");
 assert.notEqual(bySymbol.SPX.coverage,"LIVE_DECISION");
 assert.notEqual(bySymbol.XAU.coverage,"LIVE_DECISION");
});

test("ECB derived FX crosses preserve exact quote/base identity and refuse missing sides",()=>{
 const rates={USD:1.08,JPY:162,GBP:.86,CHF:.92,AUD:1.65,CAD:1.48,NZD:1.82};
 assert.equal(ecbCrossRate("EURUSD",rates),1.08);
 assert.equal(ecbCrossRate("USDJPY",rates),150);
 assert.ok(Math.abs(ecbCrossRate("GBPUSD",rates)-1.08/.86)<1e-12);
 assert.ok(Math.abs(ecbCrossRate("AUDJPY",rates)-162/1.65)<1e-12);
 assert.equal(ecbCrossRate("USDJPY",{JPY:162}),null);
 assert.equal(ecbCrossRate("USDJPY",{USD:0,JPY:162}),null);
 assert.equal(ecbCrossRate("BTCUSD",rates),null);
 assert.equal(ecbCrossRate("EURUSD",{USD:NaN}),null);
});

function series(kind,values){
 const points=values.map((close,i)=>({
   date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),
   timeMs:Date.UTC(2026,0,1+i),
   close,open:kind==="OHLC"?close-.2:null,
   high:kind==="OHLC"?close+1:null,
   low:kind==="OHLC"?close-1:null,volume:null,
 }));
 return {symbol:"EURUSD",providerSymbol:"EUR/USD",assetClass:"fx",interval:"1day",
  source:kind==="OHLC"?"TWELVE_DATA":"ECB_REFERENCE",kind,points,
  sourceUrl:"https://example.org",disclosure:"reference",retrievedAt:"2026-11-23T00:00:00Z",providerTimezone:"UTC"};
}
test("source-agnostic analysis never fabricates OHLC volume, signals or annualized volatility",()=>{
 const data=series("REFERENCE_CLOSE",Array.from({length:60},(_,i)=>1.0+i*.001));
 const r=analyzeMultiAssetSeries(data);
 assert.equal(r.observations,60);assert.equal(r.trend,"RISING");
 assert.ok(r.realizedVolatility20Pct>=0);
 assert.ok(r.twentyObservationReturnPct>0);
 assert.equal(r.lastClose,1.059);
 assert.ok(!Object.hasOwn(r,"signal")&&!Object.hasOwn(r,"probability")&&!Object.hasOwn(r,"tradeAllowed"));
 const ohlc=series("OHLC",Array.from({length:60},(_,i)=>100+i));
 assert.equal(analyzeMultiAssetSeries(ohlc).trend,"RISING");
});
test("invalid or duplicate candles fail closed",()=>{
 const item=series("OHLC",Array.from({length:60},(_,i)=>100+i));
 item.points[6].high=0;
 assert.throws(()=>analyzeMultiAssetSeries(item),/INVALID_OHLC_SERIES/);
 const duplicate=series("REFERENCE_CLOSE",[1,1.1,1.2]);
 duplicate.points[2].timeMs=duplicate.points[1].timeMs;
 assert.throws(()=>analyzeMultiAssetSeries(duplicate),/INVALID_RESEARCH_SERIES/);
 const invalid=series("REFERENCE_CLOSE",[1,0,2]);
 assert.throws(()=>analyzeMultiAssetSeries(invalid),/INVALID_RESEARCH_SERIES/);
});
test("the only multi-asset endpoint is read-only and licensed feeds never expose provider keys",()=>{
 const api=read("src/routes/api.charts-multi-asset.ts");
 const server=read("src/lib/veto-global-market-data.server.ts");
 const ui=read("src/components/markets/veto-multi-asset-research.tsx");
 const markets=read("src/routes/_shell.markets.tsx");
 const asset=read("src/routes/_shell.asset.$symbol.tsx");
 assert.match(api,/handlers:\s*\{\s*GET:/);
 assert.doesNotMatch(api,/POST:|execute\w*Order|apiKey=/i);
 assert.match(server,/VETO_CHARTS_MULTI_ASSET_DISPLAY_LICENSE_APPROVED/);
 assert.match(server,/VETO_CHARTS_TWELVEDATA_API_KEY/);
 assert.match(server,/Authorization:"apikey "\+key/);
 assert.match(server,/redirect:"error"/);
 assert.match(server,/isEcbReferencePair\(symbol\)/);
 assert.match(server,/ECB_REFERENCE/);
 assert.match(server,/source:"TWELVE_DATA"/);
 assert.doesNotMatch(server,/append\("apikey"|set\("apikey"/i);
 assert.match(ui,/data-research-unavailable/);
 assert.match(ui,/REFERENCE_CLOSE/);
 assert.match(ui,/No automated orders/);
 assert.match(markets,/<VetoGlobalMarketResearchDesk ru=\{ru\}/);
 assert.match(asset,/<VetoMultiAssetResearch asset=\{asset\} ru=\{ru\}/);
});

test("market search distinguishes instrument kind and matches listing and underlying", () => {
  assert.ok(matchesResearchAsset(ASSETS.AAPL, "apple nasdaq USD"));
  assert.ok(matchesResearchAsset(ASSETS.AAPL, "AAPL XNAS"));
  assert.ok(matchesResearchAsset(ASSETS.TSM, "semiconductors tw xnys"));
  assert.ok(matchesResearchAsset(ASSETS.EURUSD, "EUR/USD OTC"));
  assert.ok(matchesResearchAsset(ASSETS.SPY, "ETF SPX"));
  assert.ok(matchesResearchAsset(ASSETS.GLD, "gold ARCX"));
  assert.ok(!matchesResearchAsset(ASSETS.AAPL, "AAPL NYSE"));
  assert.ok(!matchesResearchAsset(ASSETS.SPX, "ETF SPX"));
  assert.ok(!matchesResearchAsset(ASSETS.AAPL, "AAPLUSDT"));
  assert.equal(researchAssetClass(ASSETS.SPY), "etfs");
  assert.equal(researchAssetClass(ASSETS.AAPL), "stocks");
});

test("listing identities are distinct across shares, funds, cash indices and reference assets", () => {
  const entries = ["AAPL", "TSM", "SPY", "SPX", "GLD", "XAU", "WTI", "USO", "EURUSD", "USDJPY"]
    .map(symbol => researchInstrument(ASSETS[symbol]));
  assert.ok(entries.every(Boolean));
  assert.equal(new Set(entries.map(i => i.id)).size, entries.length);
  assert.equal(entries[0].id, "equity:XNAS:AAPL");
  assert.equal(entries[1].kind, "depositary_receipt");
  assert.equal(entries[2].id, "etf:ARCX:SPY");
  assert.equal(entries[3].kind, "cash_index");
  assert.equal(entries[4].kind, "exchange_traded_product");
  assert.equal(entries[5].kind, "spot_reference");
  assert.equal(researchInstrument({...ASSETS.AAPL, assetClass:"crypto", symbol:"AAPLUSDT"}), null);
  assert.equal(researchInstrument(ASSETS.BTC), null);
  for (const i of [entries[3], entries[5], entries[6]]) assert.equal(i.twelveSymbol, null);
});

test("Twelve Data listing validation requires exact MIC, currency, type, timezone and interval", () => {
  const instrument = researchInstrument(ASSETS.AAPL);
  const meta = {
    symbol: "AAPL", type: "Common Stock", interval: "1day", currency: "USD",
    exchange_timezone: "America/New_York", mic_code: "XNGS",
  };
  assert.ok(matchesTwelveDataInstrument(instrument, "1day", meta));
  for (const [field, values] of [
    ["symbol", ["AAPLUSDT", "AAPL.MX", "AAP-L", undefined]],
    ["type", ["ETF", "Digital Currency", "Common Stock CFD", undefined]],
    ["currency", ["MXN", "USDT", undefined]],
    ["mic_code", ["XNAS", "XNMS", "XNYS", "ARCX", "XMEX", undefined]],
    ["exchange_timezone", ["UTC", "America/Chicago", null]],
    ["interval", ["1h", "1week", null]],
  ]) {
    for (const value of values) {
      assert.equal(matchesTwelveDataInstrument(instrument, "1day", {...meta, [field]:value}), false, field);
    }
  }
  const fund = researchInstrument(ASSETS.SPY);
  const fundMeta = {...meta, symbol:"SPY", type:"ETF", mic_code:"ARCX"};
  assert.ok(matchesTwelveDataInstrument(fund, "1day", fundMeta));
  const qqq = researchInstrument(ASSETS.QQQ);
  assert.equal(qqq.mic, "XNAS");
  assert.equal(qqq.twelveMic, "XNMS");
  assert.ok(matchesTwelveDataInstrument(qqq, "1day", {...fundMeta,symbol:"QQQ",mic_code:"XNMS"}));
  assert.ok(!matchesTwelveDataInstrument(fund,"1day",{...fundMeta,type:"Index"}));
  assert.ok(!matchesTwelveDataInstrument(fund,"1day",{...fundMeta,symbol:"SPX"}));
});

test("Twelve Data OTC metadata requires the observed pair direction and physical currency type", () => {
  const instrument = researchInstrument(ASSETS.EURUSD);
  const meta = {
    symbol: "EUR/USD", interval: "1h", type: "Physical Currency",
    currency_base: "Euro", currency_quote: "US Dollar",
  };
  assert.ok(matchesTwelveDataInstrument(instrument, "1h", meta));
  assert.ok(matchesTwelveDataInstrument(instrument, "1h", {...meta,currency_base:"EUR",currency_quote:"USD"}));
  for (const altered of [
    {...meta, symbol:"USD/EUR"},
    {...meta, currency_base:"US Dollar", currency_quote:"Euro"},
    {...meta, currency_quote:"USDT"},
    {...meta, type:"Digital Currency"},
    {...meta, type:"Physical Currency CFD"},
    {...meta, currency_base:null},
  ]) assert.equal(matchesTwelveDataInstrument(instrument, "1h", altered), false);
});

test("realized volatility uses exactly 20 observation returns and reports insufficient history", () => {
  const prices = [100, ...Array.from({length:20}, (_, i) => i % 2 ? 100 : 110)];
  const readout = analyzeMultiAssetSeries(series("REFERENCE_CLOSE", prices));
  assert.ok(Math.abs(readout.realizedVolatility20Pct - Math.log(1.1) * 100) < 1e-12);
  assert.equal(analyzeMultiAssetSeries(series("REFERENCE_CLOSE", prices.slice(1))).realizedVolatility20Pct, null);
});
