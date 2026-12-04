import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessSpotVenueRules} from "../src/domain/veto-charts-spot-venue-rules.ts";
import {assessSpotAvailableFunds} from "../src/domain/veto-charts-spot-funds.ts";

const now=Date.UTC(2026,10,15,14,0);
const order={venue:"binance",mode:"testnet",symbol:"BTCUSDT",side:"BUY",
 quantity:"0.001",limitPrice:"20000"};
const rules={venue:"binance",symbol:"BTCUSDT",status:"TRADING",
 tickSize:"0.01",quantityStep:"0.000001",minQuantity:"0.000001",
 maxQuantity:"100",minNotional:"10",maxNotional:null,
 minPrice:"1",maxPrice:"1000000",observedAt:now-500};
const funds={venue:"binance",mode:"testnet",symbol:"BTCUSDT",
 freeBase:"0.001",freeUsdt:"20.50",observedAt:now-300};

test("valid exchange filters: exact decimal notional and tick",()=>{
 assert.deepEqual(assessSpotVenueRules(order,rules,now),{ok:true});
 assert.deepEqual(assessSpotVenueRules({...order,quantity:"0.000001"},rules,now),
  {ok:false,code:"BELOW_VENUE_MIN_NOTIONAL"});
 assert.deepEqual(assessSpotVenueRules({...order,limitPrice:"20000.001"},rules,now),
  {ok:false,code:"INVALID_PRICE_TICK"});
 assert.deepEqual(assessSpotVenueRules({...order,quantity:"0.0000015"},rules,now),
  {ok:false,code:"INVALID_QUANTITY_STEP"});
});
test("venue failures: stale filter, wrong venue, nontrading, missing bounds",()=>{
 assert.deepEqual(assessSpotVenueRules(order,{...rules,observedAt:now-11000},now),
  {ok:false,code:"MARKET_RULES_STALE"});
 assert.deepEqual(assessSpotVenueRules(order,{...rules,venue:"okx"},now),
  {ok:false,code:"MARKET_NOT_TRADING"});
 assert.deepEqual(assessSpotVenueRules(order,{...rules,status:"HALTED"},now),
  {ok:false,code:"MARKET_NOT_TRADING"});
 assert.deepEqual(assessSpotVenueRules(order,{...rules,tickSize:"0"},now),
  {ok:false,code:"MARKET_RULES_INVALID"});
});
test("supports exact nonbinary boundaries and max lot/notional",()=>{
 assert.equal(assessSpotVenueRules({...order,quantity:"0.0009",limitPrice:"20000"},
   {...rules,quantityStep:"0.0001",minQuantity:"0.0001",minNotional:"18",maxNotional:"18"},now).ok,true);
 assert.deepEqual(assessSpotVenueRules({...order,quantity:"0.001"},
   {...rules,maxQuantity:"0.0009"},now),{ok:false,code:"ABOVE_MAX_QUANTITY"});
 assert.deepEqual(assessSpotVenueRules({...order,quantity:"0.001"},
   {...rules,maxNotional:"19.999999999999"},now),{ok:false,code:"ABOVE_VENUE_MAX_NOTIONAL"});
});
test("checks signed spot inventory, 2% fee reserve and stale funds",()=>{
 assert.deepEqual(assessSpotAvailableFunds(order,funds,now),{ok:true});
 assert.deepEqual(assessSpotAvailableFunds(order,{...funds,freeUsdt:"20.39"},now),
  {ok:false,code:"INSUFFICIENT_USDT_BALANCE"});
 assert.deepEqual(assessSpotAvailableFunds({...order,side:"SELL"},funds,now),
  {ok:true});
 assert.deepEqual(assessSpotAvailableFunds({...order,side:"SELL",quantity:"0.002"},funds,now),
  {ok:false,code:"INSUFFICIENT_BASE_BALANCE"});
 assert.deepEqual(assessSpotAvailableFunds(order,{...funds,observedAt:now-3000},now),
  {ok:false,code:"ACCOUNT_BALANCE_STALE"});
});
test("no accidental borrowing, quote mutation, wrong account or malformed funds",()=>{
 assert.deepEqual(assessSpotAvailableFunds(order,{...funds,venue:"bybit"},now),
  {ok:false,code:"ACCOUNT_MARKET_MISMATCH"});
 assert.deepEqual(assessSpotAvailableFunds(order,{...funds,freeUsdt:"NaN"},now),
  {ok:false,code:"ACCOUNT_BALANCE_UNAVAILABLE"});
 assert.deepEqual(assessSpotAvailableFunds({...order,side:"SHORT"},funds,now),
  {ok:false,code:"SIDE_NOT_ALLOWED"});
});
test("live spot executor must recheck venue rules, funds and block browser real orders",()=>{
 const bridge=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const venue=readFileSync(new URL("../src/lib/veto-charts-spot-venues.server.ts",import.meta.url),"utf8");
 const route=readFileSync(new URL("../src/routes/api.charts-live.ts",import.meta.url),"utf8");
 assert.match(bridge,/fetchSpotAvailableFunds/);
 assert.match(bridge,/assessSpotAvailableFunds/);
 assert.match(bridge,/fetchSpotVenueRules/);
 assert.match(bridge,/assessSpotVenueRules/);
 assert.match(venue,/\/api\/v3\/exchangeInfo/);
 assert.match(venue,/\/v5\/market\/instruments-info/);
 assert.match(venue,/\/api\/v5\/public\/instruments/);
 assert.match(venue,/\/sapi\/v1\/account\/apiRestrictions/);
 assert.match(venue,/\/v5\/user\/query-api/);
 assert.match(venue,/\/api\/v5\/account\/config/);
 assert.match(route,/LIVE_EXECUTION_REQUIRES_SERVER_AUTHORITY/);
});

test("V202 adversarial wallet decimals cannot exhaust BigInt or fabricate funds",()=>{
 const adversarial=[
  "9".repeat(60_000),"9".repeat(51),"9".repeat(33),
  "0."+"9".repeat(19),"1e9999","1".repeat(32)+".1",
  "-1","Infinity","NaN","","0001",
 ];
 for(const value of adversarial){
  assert.deepEqual(assessSpotAvailableFunds(order,{...funds,freeUsdt:value},now),
   {ok:false,code:"ACCOUNT_BALANCE_UNAVAILABLE"},`USDT=${value.slice(0,32)}`);
  assert.deepEqual(assessSpotAvailableFunds({...order,side:"SELL"},
   {...funds,freeBase:value},now),
   {ok:false,code:"ACCOUNT_BALANCE_UNAVAILABLE"},`base=${value.slice(0,32)}`);
 }
 assert.deepEqual(assessSpotAvailableFunds({...order,quantity:"1".repeat(55)},funds,now),
  {ok:false,code:"ACCOUNT_BALANCE_UNAVAILABLE"});
 assert.deepEqual(assessSpotAvailableFunds({...order,limitPrice:"9".repeat(55)},funds,now),
  {ok:false,code:"ACCOUNT_BALANCE_UNAVAILABLE"});
});

test("V202 bounded exact funds preserve valid 18-place decimals and account equality",()=>{
 assert.deepEqual(assessSpotAvailableFunds({...order,quantity:"0.001000000000000000",
  limitPrice:"20000.000000000000000000"},funds,now),{ok:true});
 assert.deepEqual(assessSpotAvailableFunds(order,{
  ...funds,freeBase:"0.001000000000000000",freeUsdt:"20.400000000000000000",
 },now),{ok:true});
 assert.deepEqual(assessSpotAvailableFunds(order,{
  ...funds,freeUsdt:"20.399999999999999999",
 },now),{ok:false,code:"INSUFFICIENT_USDT_BALANCE"});
});

test("Exchange Command preserves transaction gates and scopes Mainnet status to the account",()=>{
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-live-trading-lab.tsx",import.meta.url),"utf8");
 assert.match(ui,/test orders stay blocked until the transaction safety gates are verified/);
 assert.match(ui,/Mainnet execution depends on server, account, market and per-order authorization/);
 assert.match(ui,/mainnetStatus=listState!=="ready"\?"UNVERIFIED":pilotAccount\?"PILOT":"ACCOUNT_GATE"/);
 assert.match(ui,/PENDING_ORDER_GATE_UNAVAILABLE/);
 assert.match(ui,/RESERVATION_RELEASE_UNCONFIRMED/);
});
