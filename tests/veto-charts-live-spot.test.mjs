import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 admitSpotLimitOrder,parseStrictPositiveDecimal,DEFAULT_LIVE_RISK_CAPS,
 liveTradingHostEnabled,VETO_CHARTS_LIVE_EXECUTION_CERTIFIED,
} from "../src/domain/veto-charts-live-policy.ts";

const NOW=Date.UTC(2026,10,15,10,0);
const decisionId="69a4a9fd-94fa-4a92-8961-75ea3f503613";
const valid={
 venue:"binance",mode:"testnet",symbol:"BTCUSDT",side:"BUY",quantity:"0.001",
 limitPrice:"20000",clientOrderId:"veto_1234567890",decisionId,
};
const quote={bid:19999,ask:20000,observedAt:NOW-1000,symbol:"BTCUSDT"};
test("valid bounded spot testnet order is admissible",()=>{
 const r=admitSpotLimitOrder(valid,quote,NOW);
 assert.equal(r.ok,true);
 if(r.ok)assert.equal(r.notionalUsdt,20);
});
test("blocks malformed decimals and numeric coercion",()=>{
 for(const value of ["-1","1e5","0","NaN","Infinity","1.000000000"," 1","01",1]){
  assert.equal(parseStrictPositiveDecimal(value),null,String(value));
 }
});
test("fails closed on arbitrary fields, unsupported products and missing provenance",()=>{
 for(const patch of [
  {side:"SHORT"},{symbol:"BTCUSDT-PERP"},{venue:"hyperliquid"},
  {decisionId:"not-a-uuid"},{clientOrderId:"duplicate"},
  {mode:"paper"},{leverage:"20"},{withdraw:"true"},
 ]){
  const r=admitSpotLimitOrder({...valid,...patch},quote,NOW);
  assert.equal(r.ok,false,JSON.stringify(patch));
 }
});
test("prevents stale quote, bad book, notional over limit and harmful price",()=>{
 for(const [i,q] of [
  [{...valid,quantity:"0.002"},quote],
  [valid,{...quote,observedAt:NOW-5000}],
  [valid,{...quote,bid:20100}],
  [{...valid,limitPrice:"20300"},quote],
 ]){
  assert.equal(admitSpotLimitOrder(i,q,NOW).ok,false);
 }
});
test("live-money and testnet are disabled by default without separate host flags",()=>{
 const original1=process.env["VETO_CHARTS_REAL_TRADING_ENABLED"];
 const original2=process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"];
 const original3=process.env["VETO_CHARTS_EXCHANGE_TESTNET_ENABLED"];
 try{
  delete process.env["VETO_CHARTS_REAL_TRADING_ENABLED"];
  delete process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"];
  delete process.env["VETO_CHARTS_EXCHANGE_TESTNET_ENABLED"];
  assert.equal(liveTradingHostEnabled("live"),false);
  assert.equal(liveTradingHostEnabled("testnet"),false);
  process.env["VETO_CHARTS_REAL_TRADING_ENABLED"]="true";
  assert.equal(liveTradingHostEnabled("live"),false);
  process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"]="true";
  assert.equal(VETO_CHARTS_LIVE_EXECUTION_CERTIFIED,false);
  assert.equal(liveTradingHostEnabled("live"),false,
   "even both env flags cannot enable live until source-certified");
 }finally{
  for(const [name,value] of [
   ["VETO_CHARTS_REAL_TRADING_ENABLED",original1],
   ["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED",original2],
   ["VETO_CHARTS_EXCHANGE_TESTNET_ENABLED",original3],
  ]){if(value===undefined)delete process.env[name];else process.env[name]=value;}
 }
});
test("V192 requires atomic ledger reservation before provider order call",()=>{
 const bridge=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const reserve=bridge.indexOf('db().rpc("vc_live_reserve_spot_order"');
 const submit=bridge.indexOf("await submitSpotIocLimit(intent,credentials)");
 assert.ok(reserve>=0&&submit>reserve);
 assert.match(bridge,/SUBMISSION_UNKNOWN_RECONCILE_FIRST/);
 assert.match(bridge,/aes-256-gcm/);
 const api=readFileSync(new URL("../src/routes/api.charts-live.ts",import.meta.url),"utf8");
 assert.match(api,/verifyVetoChartsUser/);
 assert.match(api,/sameOrigin\(request\)/);
 assert.doesNotMatch(api,/VITE_.*TRADING_ENABLED/);
});
test("live scope is spot-only, never paper proof or derivatives",()=>{
 const venues=readFileSync(new URL("../src/lib/veto-charts-spot-venues.server.ts",import.meta.url),"utf8");
 assert.match(venues,/timeInForce:"IOC"/);
 assert.match(venues,/ordType:"ioc"/);
 assert.match(venues,/tdMode:"cash"/);
 assert.doesNotMatch(venues,/reduceOnly:true/);
 assert.deepEqual(DEFAULT_LIVE_RISK_CAPS.maxOrderUsdt,25);
});
