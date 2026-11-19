/**
 * Offline actual-venue-adapter HTTP integration tests.
 * Uses TypeScript transpileModule with a sealed mocked fetch and no network.
 * No real credentials are loaded or stored and no real order is submitted.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import * as crypto from "node:crypto";
import * as net from "node:net";
import ts from "typescript";
import {normalizeSpotOrderProgress} from "../src/domain/veto-charts-spot-order-state.ts";
import {
 classifyBybitSpotCreateCode,classifyOkxSpotCreateCode,
} from "../src/domain/veto-charts-spot-order-create-outcome.ts";

const source=readFileSync(new URL("../src/lib/veto-charts-spot-venues.server.ts",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{
 fileName:"veto-charts-spot-venues.server.ts",
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  esModuleInterop:true,strict:true},
 reportDiagnostics:true,
});
assert.deepEqual((compiled.diagnostics??[]).filter(d=>d.category===ts.DiagnosticCategory.Error),[],
 "Venue source must transpile cleanly before HTTP tests can begin");

let fixturePilotEnabled=false;
const known={
 "../domain/veto-charts-live-policy.ts":{liveTradingHostEnabled:(mode)=>mode==="live"&&fixturePilotEnabled},
 "node:crypto":crypto,
 "node:net":net,
 "@tanstack/react-start/server-only":{},
 "../domain/veto-charts-spot-order-state.ts":{normalizeSpotOrderProgress},
 "../domain/veto-charts-spot-order-create-outcome.ts":{
  classifyBybitSpotCreateCode,classifyOkxSpotCreateCode,
 },
};
const module={exports:{}};
const compiledRequire=(id)=>{
 if(!Object.prototype.hasOwnProperty.call(known,id))
  throw Error("UNEXPECTED_IMPORT_"+id);
 return known[id];
};
const execute=new Function("module","exports","require","fetch","AbortSignal",
 "URLSearchParams",compiled.outputText+"\nreturn module.exports;");
const venue=execute(module,module.exports,compiledRequire,
 ()=>{throw Error("REAL_FETCH_FORBIDDEN")},AbortSignal,URLSearchParams);

const credentials={apiKey:"TESTKEY_NO_LIVE_ACCESS_123456",apiSecret:"TEST_SECRET_ONLY_FOR_FIXTURES_123456",
 passphrase:"TEST_PASSPHRASE"};
const id="veto_ABC1234567";
const order={venue:"bybit",mode:"testnet",symbol:"BTCUSDT",side:"BUY",
 quantity:"0.0002",limitPrice:"100000",clientOrderId:id,
 decisionId:"69a4a9fd-94fa-4a92-8961-75ea3f503613"};
const serverResponse=(payload)=>({ok:true,text:async()=>JSON.stringify(payload)});
const fakeFetch=(payload,calls)=>{
 return async(url,init)=>{
  calls.push({url,init});
  return serverResponse(typeof payload==="function"?payload(url,init):payload);
 };
};

test("Bybit testnet order create uses signed POST with IOC, no leverage and immutable client ID",async()=>{
 const calls=[];
 const ack=await venue.submitSpotIocLimit(order,credentials,
  fakeFetch({retCode:0,result:{orderId:"provider_bybit_123",orderLinkId:id}},calls));
 assert.equal(ack.state,"ACCEPTED_NOT_FILLED");
 assert.equal(ack.exchangeOrderId,"provider_bybit_123");
 assert.equal(calls.length,1);
 assert.match(calls[0].url,/^https:\/\/api-testnet\.bybit\.com\/v5\/order\/create$/);
 const body=JSON.parse(calls[0].init.body);
 assert.equal(body.timeInForce,"IOC");
 assert.equal(body.isLeverage,"0");
 assert.equal(body.orderLinkId,id);
 assert.equal(body.category,"spot");
 assert.equal(calls[0].init.headers["X-BAPI-API-KEY"],credentials.apiKey);
 assert.ok(calls[0].init.headers["X-BAPI-SIGN"]);
});

test("Bybit timeout, overload and missing provider ID never become confirmed rejection or ACK",async()=>{
 for(const code of [10000,10006,10016,500000,110072]){
  const calls=[];
  const ack=await venue.submitSpotIocLimit(order,credentials,
   fakeFetch({retCode:code,result:{}},calls));
  assert.equal(ack.state,"UNKNOWN",String(code));
  assert.equal(calls.length,1);
 }
 const noId=await venue.submitSpotIocLimit(order,credentials,
  fakeFetch({retCode:0,result:{orderLinkId:id}},[]));
 assert.equal(noId.state,"UNKNOWN");
 const badId=await venue.submitSpotIocLimit(order,credentials,
  fakeFetch({retCode:0,result:{orderId:"provider_bybit_123",orderLinkId:"wrong"}},[]));
 assert.equal(badId.state,"UNKNOWN");
 const reject=await venue.submitSpotIocLimit(order,credentials,
  fakeFetch({retCode:110007,result:{}},[]));
 assert.equal(reject.state,"REJECTED");
});

test("OKX demo uses cash IOC, signed header and maps 50004 to UNKNOWN",async()=>{
 const intent={...order,venue:"okx"};
 const calls=[];
 const accepted=await venue.submitSpotIocLimit(intent,credentials,
  fakeFetch({code:"0",data:[{sCode:"0",clOrdId:id,ordId:"987654321012345"}]},calls));
 assert.equal(accepted.state,"ACCEPTED_NOT_FILLED");
 assert.equal(accepted.exchangeOrderId,"987654321012345");
 assert.equal(calls.length,1);
 assert.match(calls[0].url,/\/api\/v5\/trade\/order$/);
 const body=JSON.parse(calls[0].init.body);
 assert.equal(body.tdMode,"cash");
 assert.equal(body.ordType,"ioc");
 assert.equal(body.clOrdId,id);
 assert.equal(calls[0].init.headers["x-simulated-trading"],"1");
 assert.ok(calls[0].init.headers["OK-ACCESS-SIGN"]);
 const expTime=Number(calls[0].init.headers["expTime"]);
 assert.ok(Number.isSafeInteger(expTime));
 assert.ok(expTime>Date.now()&&expTime<=Date.now()+2100,
  "OKX order expires after roughly two seconds");
 for(const payload of [
  {code:"50004",data:[]},
  {code:"0",data:[{sCode:"50004",clOrdId:id}]},
  {code:"0",data:[{sCode:"0",clOrdId:id}]},
 ]){
  const status=await venue.submitSpotIocLimit(intent,credentials,fakeFetch(payload,[]));
  assert.equal(status.state,"UNKNOWN");
 }
 const rejected=await venue.submitSpotIocLimit(intent,credentials,
  fakeFetch({code:"0",data:[{sCode:"51121",clOrdId:id}]},[]));
 assert.equal(rejected.state,"REJECTED");
});

test("Binance Spot Testnet uses signed IOC query and requires safe provider order ID",async()=>{
 const intent={...order,venue:"binance"};
 const calls=[];
 const accepted=await venue.submitSpotIocLimit(intent,credentials,
  fakeFetch({clientOrderId:id,orderId:123456789012},calls));
 assert.equal(accepted.state,"ACCEPTED_NOT_FILLED");
 assert.equal(accepted.exchangeOrderId,"123456789012");
 assert.equal(calls.length,1);
 assert.match(calls[0].url,/^https:\/\/testnet\.binance\.vision\/api\/v3\/order\?/);
 const query=new URL(calls[0].url).searchParams;
 assert.equal(query.get("newClientOrderId"),id);
 assert.equal(query.get("timeInForce"),"IOC");
 assert.equal(query.get("type"),"LIMIT");
 assert.ok(query.get("signature"));
 assert.equal(calls[0].init.headers["X-MBX-APIKEY"],credentials.apiKey);
 for(const payload of [
  {clientOrderId:id,orderId:Number.MAX_SAFE_INTEGER+4},
  {clientOrderId:id},
  {clientOrderId:"different",orderId:123},
 ]){
  const status=await venue.submitSpotIocLimit(intent,credentials,fakeFetch(payload,[]));
  assert.equal(status.state,"UNKNOWN");
 }
});

test("Bybit missing realtime order falls back to history and keeps partial IOC fill",async()=>{
 const responses=[
  {retCode:0,result:{list:[]}},
  {retCode:0,result:{list:[{
   orderLinkId:id,orderId:"bybit_777",orderStatus:"PartiallyFilledCanceled",
   cumExecQty:"0.0001",
  }]}},
 ];
 const calls=[];
 const status=await venue.querySpotOrder({...order,exchangeOrderId:"bybit_777"},
  credentials,async(url,init)=>{
   calls.push({url,init});
   const response=responses.shift();
   if(!response)throw Error("UNEXPECTED_THIRD_REQUEST");
   return serverResponse(response);
  });
 assert.equal(status.state,"PARTIALLY_FILLED_CANCELLED");
 assert.equal(status.executedQuantity,"0.0001");
 assert.equal(status.exchangeOrderId,"bybit_777");
 assert.equal(calls.length,2);
 assert.match(calls[0].url,/\/v5\/order\/realtime\?/);
 assert.match(calls[1].url,/\/v5\/order\/history\?/);
 assert.equal(calls.filter(c=>c.init.method!=="GET").length,0);
});

test("OKX reconciliation locates known immutable ordId and enforces linked clOrdId",async()=>{
 const intent={...order,venue:"okx",exchangeOrderId:"555000"};
 const calls=[];
 const state=await venue.querySpotOrder(intent,credentials,
  fakeFetch({code:"0",data:[{
   ordId:"555000",clOrdId:id,state:"filled",accFillSz:"0.0002",
  }]},calls));
 assert.equal(state.state,"FILLED");
 assert.equal(state.executedQuantity,"0.0002");
 assert.match(calls[0].url,/ordId=555000/);
 assert.equal(calls[0].url.includes("clOrdId="+id),false);
 await assert.rejects(venue.querySpotOrder(intent,credentials,
  fakeFetch({code:"0",data:[{
   ordId:"555000",clOrdId:"another_order",state:"filled",accFillSz:"0.0002",
  }]},[])),/ORDER_ID_MISMATCH/);
});

test("Bybit UTA wallet is clamped to actual SPOT unborrowed quota, never margin borrowing",async()=>{
 const calls=[];
 const wallet={retCode:0,result:{list:[{
  accountType:"UNIFIED",totalInitialMargin:"0",totalMaintenanceMargin:"0",
  totalPerpUPL:"0",coin:[
   {coin:"BTC",walletBalance:"0.50000000",locked:"0.10000000",
    borrowAmount:"0",spotBorrow:"0",unrealisedPnl:"0",spotHedgingQty:"0"},
   {coin:"USDT",walletBalance:"400.00",locked:"100.00",
    borrowAmount:"0.0000",spotBorrow:"0",unrealisedPnl:"0",spotHedgingQty:"0"},
  ],
 }]}};
 const buy={retCode:0,result:{
  symbol:"BTCUSDT",side:"Buy",spotMaxTradeAmount:"19.30",
  maxTradeAmount:"999999.0",
 }};
 const sell={retCode:0,result:{
  symbol:"BTCUSDT",side:"Sell",spotMaxTradeQty:"0.0001",
  maxTradeQty:"99.9999",
 }};
 const snapshot=await venue.fetchSpotAvailableFunds(
  "bybit","testnet","BTCUSDT",credentials,async(url,init)=>{
   calls.push({url,init});
   if(url.includes("/v5/account/wallet-balance"))return serverResponse(wallet);
   if(url.includes("side=Buy"))return serverResponse(buy);
   if(url.includes("side=Sell"))return serverResponse(sell);
   throw Error("UNEXPECTED_HTTP_PATH");
  });
 assert.equal(snapshot.freeUsdt,"19.30");
 assert.equal(snapshot.freeBase,"0.0001");
 assert.equal(calls.length,3);
 assert.equal(calls.every(c=>c.init.method==="GET"),true);
 assert.equal(calls.every(c=>c.init.headers["X-BAPI-SIGN"]?.length>0),true);
});
test("Bybit missing unborrowed quota is fail-closed, never falls back to margin capacity",async()=>{
 const wallet={retCode:0,result:{list:[{
  accountType:"UNIFIED",totalInitialMargin:"0",totalMaintenanceMargin:"0",
  totalPerpUPL:"0",coin:[
   {coin:"BTC",walletBalance:"0.1",locked:"0",borrowAmount:"0",
    spotBorrow:"0",unrealisedPnl:"0",spotHedgingQty:"0"},
   {coin:"USDT",walletBalance:"100",locked:"0",borrowAmount:"0",
    spotBorrow:"0",unrealisedPnl:"0",spotHedgingQty:"0"},
  ],
 }]}};
 const buy={retCode:0,result:{
  symbol:"BTCUSDT",side:"Buy",maxTradeAmount:"1000.0",
 }};
 const sell={retCode:0,result:{
  symbol:"BTCUSDT",side:"Sell",spotMaxTradeQty:"0.1",
 }};
 await assert.rejects(venue.fetchSpotAvailableFunds("bybit","testnet",
  "BTCUSDT",credentials,async url=>{
   if(url.includes("wallet-balance"))return serverResponse(wallet);
   if(url.includes("side=Buy"))return serverResponse(buy);
   return serverResponse(sell);
  }),/ACCOUNT_BALANCE_INVALID/);
});

test("V202 Binance reconciliation keeps exact safe numeric order ID and rejects rounded JSON IDs",async()=>{
 const intent={...order,venue:"binance"};
 const status=await venue.querySpotOrder(intent,credentials,
  fakeFetch({symbol:"BTCUSDT",clientOrderId:id,orderId:123456789012,
   status:"FILLED",executedQty:"0.0002"},[]));
 assert.equal(status.state,"FILLED");
 assert.equal(status.exchangeOrderId,"123456789012");
 await assert.rejects(venue.querySpotOrder(intent,credentials,
  fakeFetch({symbol:"BTCUSDT",clientOrderId:id,
   orderId:Number.MAX_SAFE_INTEGER+4,status:"FILLED",executedQty:"0.0002"},[])),
  /VENUE_ORDER_ID_INVALID/);
});

test("V202 Binance undated quote cannot become fresh through slow HTTP response",async()=>{
 const nativeNow=Date.now;
 let clock=1_800_000_000_000;
 try{
  Date.now=()=>clock;
  const quote=await venue.fetchSpotQuote("binance","testnet","BTCUSDT",
   async()=>{clock+=4_500;return serverResponse({
    symbol:"BTCUSDT",bidPrice:"59999.99",askPrice:"60000.01",
   });});
  assert.equal(quote.bid,59999.99);
  assert.equal(quote.ask,60000.01);
  assert.equal(quote.observedAt,1_800_000_000_000);
  assert.equal(Date.now()-quote.observedAt,4_500,
   "the 3s trading freshness gate MUST see the actual network delay");
 }finally{Date.now=nativeNow;}
});

test("V202 signed Binance spot funds retain first-request timestamp, never response completion",async()=>{
 const nativeNow=Date.now;
 let clock=1_800_000_000_000;
 try{
  Date.now=()=>clock;
  const funds=await venue.fetchSpotAvailableFunds("binance","testnet",
   "BTCUSDT",credentials,async()=>{
    clock+=3_500;
    return serverResponse({canTrade:true,balances:[
     {asset:"BTC",free:"0.2"},{asset:"USDT",free:"100"},
    ]});
   });
  assert.equal(funds.freeBase,"0.2");
  assert.equal(funds.freeUsdt,"100");
  assert.equal(funds.observedAt,1_800_000_000_000);
  assert.equal(Date.now()-funds.observedAt,3_500);
 }finally{Date.now=nativeNow;}
});

test("V202 Bybit multi-request wallet never refreshes the timestamp of the initial signed balance",async()=>{
 const nativeNow=Date.now;
 let clock=1_800_000_000_000;
 try{
  Date.now=()=>clock;
  const wallet={retCode:0,result:{list:[{
   accountType:"UNIFIED",totalInitialMargin:"0",totalMaintenanceMargin:"0",
   totalPerpUPL:"0",coin:[
    {coin:"BTC",walletBalance:"0.20",locked:"0.00",borrowAmount:"0",
     spotBorrow:"0",unrealisedPnl:"0",spotHedgingQty:"0"},
    {coin:"USDT",walletBalance:"100",locked:"0",borrowAmount:"0",
     spotBorrow:"0",unrealisedPnl:"0",spotHedgingQty:"0"},
   ],
  }]}};
  const fetcher=async url=>{
   clock+=1_600; // simulate wallet + two quota requests totaling 4.8 seconds
   if(url.includes("/v5/account/wallet-balance"))return serverResponse(wallet);
   if(url.includes("side=Buy"))return serverResponse({retCode:0,result:{
    symbol:"BTCUSDT",side:"Buy",spotMaxTradeAmount:"25",
   }});
   if(url.includes("side=Sell"))return serverResponse({retCode:0,result:{
    symbol:"BTCUSDT",side:"Sell",spotMaxTradeQty:"0.1",
   }});
   throw Error("UNEXPECTED_TEST_ENDPOINT");
  };
  const funds=await venue.fetchSpotAvailableFunds("bybit","testnet",
   "BTCUSDT",credentials,fetcher);
  assert.equal(funds.freeUsdt,"25");
  assert.equal(funds.freeBase,"0.1");
  assert.equal(funds.observedAt,1_800_000_000_000);
  assert.equal(Date.now()-funds.observedAt,4_800);
 }finally{Date.now=nativeNow;}
});

test("V202 rejects advertised and chunked oversized venue bodies without unbounded buffering",async()=>{
 const huge="x".repeat(64_001);
 await assert.rejects(venue.fetchSpotQuote("binance","testnet","BTCUSDT",
  async()=>new Response(huge,{
   status:200,headers:{"content-length":"64001"},
  })),/VENUE_RESPONSE_OVERSIZE/);
 const chunked=()=>new ReadableStream({
  start(controller){
   controller.enqueue(new TextEncoder().encode("a".repeat(32_100)));
   controller.enqueue(new TextEncoder().encode("b".repeat(32_100)));
   controller.close();
  },
 });
 await assert.rejects(venue.fetchSpotQuote("binance","testnet","BTCUSDT",
  async()=>new Response(chunked(),{status:200})),/VENUE_RESPONSE_OVERSIZE/);
 const ok=await venue.fetchSpotQuote("binance","testnet","BTCUSDT",
  async()=>new Response(JSON.stringify({
   symbol:"BTCUSDT",bidPrice:"99.99",askPrice:"100.01",
  }),{status:200}));
 assert.equal(ok.ask,100.01,"normal streamed venue JSON still works");
});

test("V202 rejects malformed upstream UTF-8 in streamed venue JSON",async()=>{
 const body=Uint8Array.from([0x7b,0x22,0xc3,0x28,0x22,0x7d]);
 await assert.rejects(venue.fetchSpotQuote("binance","testnet","BTCUSDT",
  async()=>new Response(body,{status:200})),/VENUE_INVALID_RESPONSE/);
});

test("the existing signed spot dispatcher cannot send a MAINNET request", async () => {
 for (const name of ["binance", "bybit", "okx"]) {
  const transport = [];
  await assert.rejects(
   venue.submitSpotIocLimit({ ...order, venue: name, mode: "live" }, credentials, fakeFetch({}, transport)),
   /MAINNET_DISPATCH_REQUIRES_EXECUTION_AUTHORITY/,
  );
  assert.equal(transport.length, 0);
 }
});

test("quote parser rejects non-decimal fields rather than coercing their values", async () => {
 for (const bidPrice of [true, 60000, "6e4", " 60000", {}]) {
  await assert.rejects(venue.fetchSpotQuote("binance", "live", "BTCUSDT",
   fakeFetch({ symbol: "BTCUSDT", bidPrice, askPrice: "60001" }, [])), /VENUE_INVALID_QUOTE/);
 }
});

test("Binance metadata must explicitly permit spot trading", async () => {
 const market = { symbol: "BTCUSDT", status: "TRADING", filters: [] };
 await assert.rejects(venue.fetchSpotVenueRules("binance", "live", "BTCUSDT",
  fakeFetch({ symbols: [market] }, [])), /VENUE_MARKET_DISABLED/);
 await assert.rejects(venue.fetchSpotVenueRules("binance", "live", "BTCUSDT",
  fakeFetch({ symbols: [{ ...market, isSpotTradingAllowed: true }] }, [])), /VENUE_FILTERS_MISSING/);
});

test("gated Mainnet Binance pilot emits the signed Spot IOC once using only approved terms",async()=>{
 const intent={...order,venue:"binance",mode:"live"};
 const calls=[];
 const transport=fakeFetch({clientOrderId:id,orderId:42},calls);
 await assert.rejects(venue.submitClaimedBinanceSpotPilot(intent,credentials,transport),
  /MAINNET_DISPATCH_REQUIRES_EXECUTION_AUTHORITY/);
 assert.equal(calls.length,0);
 fixturePilotEnabled=true;
 try{
  await assert.rejects(venue.submitClaimedBinanceSpotPilot({...intent,venue:"okx"},credentials,transport),
   /MAINNET_DISPATCH_REQUIRES_EXECUTION_AUTHORITY/);
  const ack=await venue.submitClaimedBinanceSpotPilot(intent,credentials,transport);
  assert.equal(ack.state,"ACCEPTED_NOT_FILLED");
  assert.equal(calls.length,1);
  const record=calls[0],url=new URL(record.url);
  assert.equal(record.init.method,"POST");
  assert.equal(url.origin,"https://api.binance.com");
  assert.equal(url.pathname,"/api/v3/order");
  assert.equal(url.searchParams.get("symbol"),intent.symbol);
  assert.equal(url.searchParams.get("quantity"),intent.quantity);
  assert.equal(url.searchParams.get("price"),intent.limitPrice);
  assert.equal(url.searchParams.get("newClientOrderId"),id);
  assert.equal(url.searchParams.get("timeInForce"),"IOC");
  assert.match(url.searchParams.get("signature"),/^[a-f0-9]{64}$/);
 }finally{fixturePilotEnabled=false;}
});
