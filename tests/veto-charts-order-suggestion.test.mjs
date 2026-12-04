import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {suggestManualSpotOrder} from "../src/domain/veto-charts-spot-order-suggestion.ts";
import {assessSpotVenueRules} from "../src/domain/veto-charts-spot-venue-rules.ts";

const now=Date.UTC(2026,10,15,12,0);
const rules={venue:"binance",symbol:"BTCUSDT",status:"TRADING",
 tickSize:"0.01",quantityStep:"0.000001",minQuantity:"0.000001",
 maxQuantity:"100",minNotional:"10",maxNotional:null,
 minPrice:"1",maxPrice:"1000000",observedAt:now-500};
const propose=(r=rules,side="BUY",price=100000)=>suggestManualSpotOrder(r,side,price,now);

test("BTC quote generates a valid ~$20 order under the $25 source risk cap",()=>{
 const quote=propose();
 assert.deepEqual(quote,{quantity:"0.0002",limitPrice:"100000",targetUsdt:"20"});
 assert.ok(assessSpotVenueRules({venue:rules.venue,symbol:rules.symbol,
  quantity:quote.quantity,limitPrice:quote.limitPrice},rules,now).ok);
 assert.ok(Number(quote.quantity)*Number(quote.limitPrice)<=20);
});
test("venue price tick is rounded outward for IOC buy and inward for sell",()=>{
 const buy=propose(rules,"BUY",100000.005);
 const sell=propose(rules,"SELL",100000.005);
 assert.equal(buy.limitPrice,"100000.01");
 assert.equal(sell.limitPrice,"100000");
 assert.ok(Number(buy.quantity)*Number(buy.limitPrice)<=20);
 assert.ok(Number(sell.quantity)*Number(sell.limitPrice)<=20);
});
test("Bybit/OKX step sizes and low-priced SOL have a safe default",()=>{
 for(const config of [
  {...rules,venue:"bybit",quantityStep:"0.00001",minQuantity:"0.00001"},
  {...rules,venue:"okx",quantityStep:"0.0001",minQuantity:"0.0001"},
  {...rules,venue:"binance",symbol:"SOLUSDT",quantityStep:"0.001",
   minQuantity:"0.001",tickSize:"0.01"},
 ]){
  const price=config.symbol==="SOLUSDT"?182.47:100000;
  const quote=propose(config,"BUY",price);
  assert.ok(quote,config.venue+" "+config.symbol);
  assert.ok(assessSpotVenueRules({
   venue:config.venue,symbol:config.symbol,
   quantity:quote.quantity,limitPrice:quote.limitPrice,
  },config,now).ok);
  const value=Number(quote.quantity)*Number(quote.limitPrice);
  assert.ok(value>=5&&value<=20,value);
 }
});
test("no default if venue min order, lot step, stale rules or price drift conflict",()=>{
 const cases=[
  [ {...rules,minNotional:"30"},100000 ],
  [ {...rules,minQuantity:"0.001"},100000 ],
  [ {...rules,quantityStep:"0.001"},100000 ],
  [ {...rules,observedAt:now-15000},100000 ],
  [ {...rules,tickSize:"1000"},100001 ],
  [ {...rules,status:"HALTED"},100000 ],
  [ {...rules,quantityStep:"wrong"},100000 ],
 ];
 for(const [r,p] of cases)assert.equal(propose(r,"BUY",p),null,JSON.stringify(r));
 assert.equal(propose(rules,"BUY",0),null);
 assert.equal(propose(rules,"BUY",Infinity),null);
});
test("quote suggestions are not execution authority and cannot bypass server guards",()=>{
 const bridge=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const api=readFileSync(new URL("../src/routes/api.charts-live.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-live-trading-lab.tsx",import.meta.url),"utf8");
 assert.match(bridge,/suggestManualSpotOrder\(/);
 assert.match(bridge,/admitSpotLimitOrder\(raw,quote,Date\.now\(\)/);
 assert.match(bridge,/assessSpotAvailableFunds\(intent,funds,Date\.now\(\)/);
 assert.match(api,/quoteChartsSpot\(owner\.id,accountId,body\["symbol"\],body\["side"\]\)/);
 assert.match(ui,/r\.suggestion\.quantity/);
 assert.match(ui,/r\.suggestion\.limitPrice/);
 assert.match(ui,/const pilotAccount=pilotEnabled[\s\S]*?c\.status==="LIVE_APPROVED"/);
});
