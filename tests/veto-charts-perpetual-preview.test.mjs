import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {test} from "node:test";
import {previewPerpetualPlan} from "../src/domain/veto-charts-perpetual-risk.ts";
import {fetchPerpetualAccountSettings,fetchPerpetualMarket,fetchPerpetualTakerFee} from "../src/lib/veto-charts-perpetual-markets.server.ts";

const now=Date.now();
const linear={venue:"bybit",base:"BTC",instrument:"BTCUSDT",settlement:"USDT",quantityUnit:"BASE",
 basePerUnit:"1",quantityStep:"0.001",minimumQuantity:"0.001",maximumQuantity:"100",
 minimumNotional:"5",priceTick:"0.1",sizeDecimals:null,maximumLeverage:"50",leverageStep:"1",
 markPrice:"100",fundingRate:"0.001",observedAt:now,fundingObservedAt:now};
const order={side:"LONG",availableMargin:"100",lossBudget:"10",stopPrice:"95",leverage:"4",
 takerFeeBps:"10",exitSlippageBps:"50",fundingSettlements:1};
const preview=(changes={},rules={})=>previewPerpetualPlan({...order,...changes},{...linear,...rules},now);

test("position sizing rounds down and reserves adverse funding, two fees and exit slippage",()=>{
 const value=preview();
 assert.equal(value.ok,true);
 assert.equal(value.tradingAuthorized,false);
 assert.equal(value.quantity,"1.733");
 assert.equal(value.notional,"173.3");
 assert.equal(value.initialMargin,"43.325");
 assert.equal(value.estimatedFundingReserve,"0.1733");
 assert.equal(value.estimatedTradingFees,"0.337111825");
 assert.ok(Number(value.estimatedStopLoss)<=10);
 assert.ok(Number(value.estimatedStopLoss)+0.001*5.769525>10);
});

test("leverage changes the margin used and never raises the loss budget",()=>{
 const x2=preview({leverage:"2"}), x4=preview({leverage:"4"});
 assert.equal(x2.quantity,x4.quantity);
 assert.equal(Number(x2.initialMargin),Number(x4.initialMargin)*2);
 const marginLimited=preview({availableMargin:"20",leverage:"2"});
 assert.ok(Number(marginLimited.initialMargin)+Number(marginLimited.estimatedTradingFees)+Number(marginLimited.estimatedFundingReserve)<=20);
 assert.ok(Number(marginLimited.quantity)<Number(x2.quantity));
});

test("long and short stops, liquidation margin exhaustion, limits and stale data fail closed",()=>{
 assert.equal(preview({side:"SHORT",stopPrice:"95"}).code,"INVALID_STOP");
 assert.equal(preview({side:"SHORT",stopPrice:"105"}).ok,true);
 assert.equal(preview({stopPrice:"95.01"}).code,"INVALID_STOP");
 assert.equal(preview({leverage:"20"}).code,"STOP_BEYOND_ISOLATED_MARGIN");
 assert.equal(preview({leverage:"51"}).code,"VENUE_LEVERAGE_LIMIT");
 assert.equal(preview({leverage:"1.5"}).code,"INVALID_PLAN");
 assert.equal(preview({leverage:"3"},{leverageStep:"3"}).code,"VENUE_LEVERAGE_LIMIT");
 assert.equal(preview({lossBudget:"0.01"}).code,"SIZE_BELOW_VENUE_MINIMUM");
 assert.equal(preview({},{observedAt:now-16000}).code,"STALE_MARKET");
 assert.equal(preview({},{fundingObservedAt:now-121000}).code,"STALE_MARKET");
 assert.equal(preview({},{fundingObservedAt:now+1}).code,"STALE_MARKET");
 assert.equal(preview({},{priceTick:"0"}).code,"INVALID_STOP");
 assert.equal(preview({takerFeeBps:"-1"}).code,"INVALID_PLAN");
});

test("OKX converts lots to base quantity and Hyperliquid validates significant figures",()=>{
 const okx=preview({}, {venue:"okx",quantityUnit:"CONTRACTS",basePerUnit:"0.01",
  quantityStep:"1",minimumQuantity:"1",maximumQuantity:"1000"});
 assert.equal(okx.quantity,"173");
 assert.equal(okx.baseQuantity,"1.73");
 assert.equal(okx.notional,"173");
 const rules={venue:"hyperliquid",settlement:"USDC",sizeDecimals:4,priceTick:null,
  quantityStep:"0.0001",markPrice:"10555"};
 assert.equal(preview({stopPrice:"10500"},rules).ok,true);
 assert.equal(preview({stopPrice:"10500.1"},rules).code,"INVALID_STOP");
 assert.equal(preview({stopPrice:"95.001"},{...rules,markPrice:"100"}).code,"INVALID_STOP");
});

const sample={
 binance:{
  "/fapi/v1/exchangeInfo":{symbols:[{symbol:"BTCUSDT",status:"TRADING",contractType:"PERPETUAL",
   baseAsset:"BTC",quoteAsset:"USDT",marginAsset:"USDT",filters:[
    {filterType:"PRICE_FILTER",tickSize:"0.1"},
    {filterType:"LOT_SIZE",stepSize:"0.001",minQty:"0.001",maxQty:"9"},
    {filterType:"MIN_NOTIONAL",notional:"100"},
   ]}]},
  "/fapi/v1/premiumIndex":{symbol:"BTCUSDT",markPrice:"50000.1",lastFundingRate:"-0.0001",time:now},
 },
 bybit:{
  "/v5/market/instruments-info":{retCode:0,result:{category:"linear",list:[
   {symbol:"BTCUSDT",status:"Trading",contractType:"LinearPerpetual",baseCoin:"BTC",quoteCoin:"USDT",settleCoin:"USDT",
    lotSizeFilter:{qtyStep:"0.001",minOrderQty:"0.001",maxOrderQty:"30",minNotionalValue:"5"},
    priceFilter:{tickSize:"0.1"},leverageFilter:{minLeverage:"1.00",maxLeverage:"100",leverageStep:"0.01"}},
  ]}},
  "/v5/market/tickers":{time:now,retCode:0,result:{category:"linear",list:[
   {symbol:"BTCUSDT",markPrice:"50100",fundingRate:"0.0001"},
  ]}},
 },
 okx:{
  "/api/v5/public/instruments":{code:"0",data:[
   {instId:"BTC-USDT-SWAP",instType:"SWAP",state:"live",ctType:"linear",ctVal:"0.01",ctMult:"1",
    ctValCcy:"BTC",settleCcy:"USDT",lotSz:"0.01",minSz:"0.01",maxLmtSz:"10000",tickSz:"0.1",lever:"100",groupId:"3"},
  ]},
  "/api/v5/public/mark-price":{code:"0",data:[{instId:"BTC-USDT-SWAP",instType:"SWAP",markPx:"50200",ts:String(now)}]},
  "/api/v5/public/funding-rate":{code:"0",data:[{instId:"BTC-USDT-SWAP",instType:"SWAP",fundingRate:"0.0000510446987243",ts:String(now)}]},
 },
 hyperliquid:{"/info":[{universe:[{name:"ETH",szDecimals:4,maxLeverage:20},{name:"BTC",szDecimals:5,maxLeverage:40}]},
  [{markPx:"3000",oraclePx:"3001",funding:"0.01"},{markPx:"50300",oraclePx:"50299",funding:"0.00001"}]]},
};

const origins={binance:"https://fapi.binance.com",bybit:"https://api.bybit.com",okx:"https://www.okx.com",hyperliquid:"https://api.hyperliquid.xyz"};
function marketFixture(venue,values=sample[venue]) {
 return async (url,init)=>{
  const parsed=new URL(url);
  assert.equal(parsed.origin,origins[venue]);
  assert.equal(init.redirect,"error");
  if(venue==="hyperliquid") assert.deepEqual(JSON.parse(init.body),{type:"metaAndAssetCtxs"});
  else assert.equal(init.method,undefined);
  assert.ok(Object.hasOwn(values,parsed.pathname));
  return Response.json(values[parsed.pathname]);
 };
}
for(const [venue,mark] of Object.entries({binance:"50000.1",bybit:"50100",okx:"50200",hyperliquid:"50300"})){
 test(venue+" normalizes its native perpetual instrument, price and funding",async()=>{
  const market=await fetchPerpetualMarket(venue,"BTC",marketFixture(venue));
  assert.equal(market.venue,venue);
  assert.equal(market.markPrice,mark);
  assert.equal(market.quantityUnit,venue==="okx"?"CONTRACTS":"BASE");
  assert.equal(market.settlement,venue==="hyperliquid"?"USDC":"USDT");
  if(venue==="hyperliquid"){
   assert.equal(market.quantityStep,"0.00001");
   assert.equal(market.quoteCurrency,"USDT");
   assert.equal(market.fundingReferencePrice,"50299");
   assert.equal(market.fundingIntervalMinutes,60);
  }
  if(venue==="okx"){
   assert.equal(market.basePerUnit,"0.01");
   assert.equal(market.fundingRate,"0.0000510446987243");
  }
 });
}
test("mismatched contracts, missing venue rules and rate limits do not yield a risk preview",async()=>{
 const inverse=structuredClone(sample.okx);
 inverse["/api/v5/public/instruments"].data[0].ctType="inverse";
 await assert.rejects(fetchPerpetualMarket("okx","BTC",marketFixture("okx",inverse)),/VENUE_CONTRACT_MISMATCH/);
 const duplicate=structuredClone(sample.bybit);
 duplicate["/v5/market/tickers"].result.list.push(duplicate["/v5/market/tickers"].result.list[0]);
 await assert.rejects(fetchPerpetualMarket("bybit","BTC",marketFixture("bybit",duplicate)),/VENUE_INSTRUMENT_UNVERIFIED/);
 await assert.rejects(fetchPerpetualMarket("binance","BTC",async()=>new Response("unavailable",{status:429})),/VENUE_UNAVAILABLE/);
});
test("signed fees are instrument-specific, read-only and use the native fee convention",async()=>{
 const credentials={apiKey:"fake-futures-key",apiSecret:"fake-futures-secret",passphrase:"fake-okx-passphrase"};
 const mac=(input,encoding="hex")=>createHmac("sha256",credentials.apiSecret).update(input).digest(encoding);
 for(const [venue,expected] of Object.entries({binance:"5",bybit:"5.5",okx:"4.5",hyperliquid:"3.15"})){
  const market=await fetchPerpetualMarket(venue,"BTC",marketFixture(venue));
  const account=venue==="hyperliquid"?{venue,wallet:"0x"+"1".repeat(40)}:{venue,credentials};
  const fee=await fetchPerpetualTakerFee(market,account,async (url,init)=>{
   const parsed=new URL(url);
   if(venue==="hyperliquid"){
    assert.equal(init.method,"POST");
    assert.deepEqual(JSON.parse(init.body),{type:"userFees",user:account.wallet});
    return Response.json({userCrossRate:"0.000315"});
   }
   assert.equal(init.method,undefined);
   if(venue==="binance"){
    assert.equal(parsed.pathname,"/fapi/v1/commissionRate");
    const signature=parsed.searchParams.get("signature");
    parsed.searchParams.delete("signature");
    assert.equal(signature,mac(parsed.searchParams.toString()));
    assert.equal(init.headers["X-MBX-APIKEY"],credentials.apiKey);
    return Response.json({symbol:"BTCUSDT",takerCommissionRate:"0.0005"});
   }
   if(venue==="bybit"){
    assert.equal(parsed.pathname,"/v5/account/fee-rate");
    const headers=init.headers;
    assert.equal(headers["X-BAPI-SIGN"],mac(headers["X-BAPI-TIMESTAMP"]+credentials.apiKey+"3000"+parsed.search.slice(1)));
    return Response.json({retCode:0,result:{category:"linear",list:[{symbol:"BTCUSDT",takerFeeRate:"0.00055"}]}});
   }
   assert.equal(parsed.pathname,"/api/v5/account/trade-fee");
   assert.equal(init.headers["OK-ACCESS-SIGN"],mac(init.headers["OK-ACCESS-TIMESTAMP"]+"GET"+parsed.pathname+parsed.search,"base64"));
   return Response.json({code:"0",data:[{instType:"SWAP",feeGroup:[{groupId:"3",taker:"-0.00045"},{groupId:"1",taker:"-0.001"}]}]});
  });
  assert.equal(fee,expected);
 }
 await assert.rejects(fetchPerpetualTakerFee(linear,{venue:"binance",credentials},async()=>assert.fail()),/VENUE_ACCOUNT_MISMATCH/);
});


test("account reads preserve venue margin modes and avoid pretending that flat positions are configured",async()=>{
 const credentials={apiKey:"fixture-key",apiSecret:"fixture-secret",passphrase:"fixture-passphrase"};
 const fixtures={
  binance:{
   "/fapi/v1/symbolConfig":[{symbol:"BTCUSDT",leverage:5,marginType:"ISOLATED",isAutoAddMargin:false}],
   "/fapi/v1/positionSide/dual":{dualSidePosition:true},
  },
  bybit:{
   "/v5/account/info":{retCode:0,result:{marginMode:"ISOLATED_MARGIN"}},
   "/v5/position/list":{retCode:0,result:{category:"linear",list:[{symbol:"BTCUSDT",positionIdx:0,leverage:"3",autoAddMargin:1}]}},
  },
  okx:{"/api/v5/account/config":{code:"0",data:[{posMode:"net_mode"}]}},
  hyperliquid:{"/info":{assetPositions:[{position:{coin:"ETH",leverage:{type:"cross",value:3}}}]}},
 };
 const observations={
  binance:{positionMode:"HEDGE",marginMode:"ISOLATED",leverage:"5",autoAddMargin:false},
  bybit:{positionMode:"ONE_WAY",marginMode:"ISOLATED",leverage:"3",autoAddMargin:true},
  okx:{positionMode:"ONE_WAY",marginMode:"UNVERIFIED",leverage:null,autoAddMargin:null},
  hyperliquid:{positionMode:"UNVERIFIED",marginMode:"UNVERIFIED",leverage:null,autoAddMargin:null},
 };
 for(const venue of Object.keys(fixtures)){
  const market=await fetchPerpetualMarket(venue,"BTC",marketFixture(venue));
  const account=venue==="hyperliquid"?{venue,wallet:"0x"+"1".repeat(40)}:{venue,credentials};
  const settings=await fetchPerpetualAccountSettings(market,account,async(url,init)=>{
   const path=new URL(url).pathname;
   assert.ok(Object.hasOwn(fixtures[venue],path));
   if(venue==="hyperliquid")assert.equal(JSON.parse(init.body).type,"clearinghouseState");
   else assert.equal(init.method,undefined);
   return Response.json(fixtures[venue][path]);
  });
  assert.deepEqual(settings,observations[venue]);
 }
});
