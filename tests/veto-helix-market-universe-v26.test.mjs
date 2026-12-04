import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseHelixInstruments,searchHelixInstruments} from "../src/domain/veto-helix-market-universe.ts";

const bFilters=[
  {filterType:"PRICE_FILTER",tickSize:"0.10"},
  {filterType:"LOT_SIZE",minQty:"0.001",stepSize:"0.001"},
  {filterType:"MIN_NOTIONAL",notional:"5"},
];
test("Binance spot catalogue only accepts actively trading instruments",()=>{
  const data={symbols:[
    {symbol:"BTCUSDT",baseAsset:"BTC",quoteAsset:"USDT",status:"TRADING",
      isSpotTradingAllowed:true,filters:bFilters},
    {symbol:"ETHUSDT",baseAsset:"ETH",quoteAsset:"USDT",status:"BREAK",filters:bFilters},
    {symbol:"SOLUSDT",baseAsset:"SOL",quoteAsset:"USDT",status:"TRADING",
      isSpotTradingAllowed:false,filters:bFilters},
  ]};
  const rows=parseHelixInstruments("binance","spot",data);
  assert.equal(rows.length,1);
  assert.equal(rows[0].symbol,"BTCUSDT");
  assert.equal(rows[0].priceTick,"0.10");
  assert.equal(rows[0].minNotional,"5");
  assert.equal(rows[0].liveExecutionGrant,false);
});

test("Binance USD-M supports both USDT and USDC settlement as separate entries",()=>{
  const info={symbols:[
    {symbol:"BTCUSDT",baseAsset:"BTC",quoteAsset:"USDT",marginAsset:"USDT",status:"TRADING",
      contractType:"PERPETUAL",filters:bFilters},
    {symbol:"ETHUSDC",baseAsset:"ETH",quoteAsset:"USDC",marginAsset:"USDC",status:"TRADING",
      contractType:"PERPETUAL",filters:bFilters},
    {symbol:"SOLUSDT",baseAsset:"SOL",quoteAsset:"USDT",marginAsset:"USDT",status:"PENDING_TRADING",
      contractType:"PERPETUAL",filters:bFilters},
  ]};
  const rows=parseHelixInstruments("binance","usd_m",info);
  assert.deepEqual(rows.map(row=>row.symbol),["BTCUSDT","ETHUSDC"]);
  assert.deepEqual(rows.map(row=>row.settlement),["USDT","USDC"]);
  assert.ok(rows.every(row=>row.liveExecutionGrant===false));
});

test("Binance COIN-M uses inverse units and keeps numeric contract size",()=>{
  const info={symbols:[{symbol:"BTCUSD_PERP",pair:"BTCUSD",baseAsset:"BTC",quoteAsset:"USD",
    marginAsset:"BTC",contractStatus:"TRADING",contractType:"PERPETUAL",
    contractSize:100,filters:bFilters}]};
  const rows=parseHelixInstruments("binance","coin_m",info);
  assert.equal(rows.length,1);
  assert.equal(rows[0].settlement,"BTC");
  assert.equal(rows[0].contractSize,"100");
  assert.equal(rows[0].quantityUnit,"CONTRACTS");
});

test("Bybit spot, linear and inverse stay distinct and filter delisted assets",()=>{
  const result=(list)=>({retCode:0,result:{list}});
  const spot=parseHelixInstruments("bybit","spot",result([
    {symbol:"ETHUSDT",baseCoin:"ETH",quoteCoin:"USDT",status:"Trading",
      lotSizeFilter:{basePrecision:"0.00001",minOrderQty:"0.001",minOrderAmt:"5"},
      priceFilter:{tickSize:"0.01"}},
  ]));
  const linear=parseHelixInstruments("bybit","usd_m",result([
    {symbol:"BTCUSDT",baseCoin:"BTC",quoteCoin:"USDT",settleCoin:"USDT",
      status:"Trading",contractType:"LinearPerpetual"},
    {symbol:"ETHUSDT",baseCoin:"ETH",quoteCoin:"USDT",settleCoin:"USDT",
      status:"Closed",contractType:"LinearPerpetual"},
  ]));
  const inverse=parseHelixInstruments("bybit","coin_m",result([
    {symbol:"BTCUSD",baseCoin:"BTC",quoteCoin:"USD",settleCoin:"BTC",
      status:"Trading",contractType:"InversePerpetual"},
    {symbol:"ETHUSDT",baseCoin:"ETH",quoteCoin:"USDT",settleCoin:"USDT",
      status:"Trading",contractType:"LinearPerpetual"},
  ]));
  assert.equal(spot.length,1);
  assert.equal(spot[0].minNotional,"5");
  assert.equal(linear.length,1);
  assert.equal(inverse.length,1);
  assert.equal(inverse[0].settlement,"BTC");
  assert.equal(inverse[0].liveExecutionGrant,false);
  assert.deepEqual(parseHelixInstruments("bybit","spot",{retCode:10001,result:{list:[]}}),[]);
});

test("OKX USDT swap and coin inverse swap do not mix with spot",()=>{
  const results={code:"0",data:[
    {instType:"SWAP",instId:"BTC-USDT-SWAP",ctType:"linear",ctValCcy:"BTC",
      quoteCcy:"USDT",settleCcy:"USDT",state:"live",lotSz:"1",minSz:"1",tickSz:"0.1"},
    {instType:"SWAP",instId:"BTC-USD-SWAP",ctType:"inverse",ctValCcy:"USD",
      quoteCcy:"USD",settleCcy:"BTC",state:"live",lotSz:"1",minSz:"1",tickSz:"0.1"},
    {instType:"SWAP",instId:"ETH-USDT-SWAP",ctType:"linear",ctValCcy:"ETH",
      quoteCcy:"USDT",settleCcy:"USDT",state:"suspend",lotSz:"1",minSz:"1",tickSz:"0.1"},
  ]};
  const linear=parseHelixInstruments("okx","usd_m",results);
  const inverse=parseHelixInstruments("okx","coin_m",results);
  assert.deepEqual(linear.map(x=>x.symbol),["BTC-USDT-SWAP"]);
  assert.deepEqual(inverse.map(x=>x.symbol),["BTC-USD-SWAP"]);
  assert.equal(inverse[0].base,"BTC");
  assert.equal(linear[0].quantityUnit,"CONTRACTS");
  assert.equal(inverse[0].settlement,"BTC");
  assert.deepEqual(parseHelixInstruments("okx","coin_m",{code:"502",data:[]}),[]);
});

test("market search is metadata-only and cannot grant execution",()=>{
  const rows=parseHelixInstruments("binance","spot",{
    symbols:[{symbol:"BTCUSDT",baseAsset:"BTC",quoteAsset:"USDT",status:"TRADING"},
      {symbol:"ETHBTC",baseAsset:"ETH",quoteAsset:"BTC",status:"TRADING"}],
  });
  assert.equal(searchHelixInstruments(rows,"BTC",20).length,2);
  assert.equal(searchHelixInstruments(rows,"USDT",20).length,1);
  assert.ok(rows.every(row=>row.liveExecutionGrant===false));
});

test("public market endpoint cannot send an order or accept caller-controlled hosts",()=>{
  const route=readFileSync("src/routes/api.helix-market-universe.ts","utf8");
  const server=readFileSync("src/lib/veto-helix-market-universe.server.ts","utf8");
  const browser=readFileSync("src/components/charts/veto-helix-market-universe.tsx","utf8");
  const shell=readFileSync("src/routes/helix-private.tsx","utf8");
  assert.match(route,/GET:async/);
  assert.doesNotMatch(route,/POST:async|controlChartsBot|submitCharts/);
  assert.match(server,/allowedVenues=new Set\(\["binance","bybit","okx"\]\)/);
  assert.match(server,/allowedSegments=new Set\(\["spot","usd_m","coin_m"\]\)/);
  assert.match(server,/liveExecutionAuthorized:false/);
  assert.doesNotMatch(server,/apiKey|apiSecret|privateKey|Authorization:/);
  assert.match(browser,/VetoHelixMarketUniverse/);
  assert.match(browser,/liveExecutionAuthorized!==false/);
  assert.match(shell,/\{view === "markets" && <VetoHelixMarketUniverse ru=\{ru\}\/>\}/);
  assert.match(browser,/COIN-M and USDⓈ-M use different settlement and contract sizes/);
});

test("public market universe CSS supports keyboard, mobile and reduced motion",()=>{
  const css=readFileSync("src/components/charts/veto-helix-market-universe.css","utf8");
  assert.match(css,/\[data-veto-helix-workspace\]/);
  assert.match(css,/@media\(max-width:450px\)/);
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/:focus-visible/);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});
