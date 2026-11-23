import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ASSET_CATALOG} from "../src/domain/asset-catalog.ts";
import {analyzeMultiAssetSeries,ecbCrossRate,isEcbReferencePair} from "../src/domain/veto-multi-asset-research.ts";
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
 assert.doesNotMatch(api,/POST:|trade|execute\w*Order|apiKey=/i);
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
