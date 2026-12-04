import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseHyperliquidDerivatives, parseBinanceDerivatives, parseBybitDerivatives,
  parseDerivativesEnvelope, collectVetoDerivatives, summarizeVetoFunding,
} from "../src/data/market/veto-derivatives-context.ts";

const now = Date.now();
const hyper = () => [{ universe:[{name:"ETH"},{name:"BTC"},{name:"SOL"}] }, [
  {markPx:"2000",openInterest:"10",funding:"0.0002"},
  {markPx:"65000",openInterest:"100",funding:"-0.00005"},
  {markPx:"130",openInterest:"8",funding:"0"},
]];
const binPrem = () => ({
  symbol:"BTCUSDT",markPrice:"64995.3",lastFundingRate:"0.0001",time:now-2000,
});
const binOi = () => ({ symbol:"BTCUSDT",openInterest:"250",time:now-1500 });
const bybit = () => ({
  retCode:0,time:now-1800,result:{category:"linear",list:[{
    symbol:"BTCUSDT",markPrice:"65020",openInterest:"120",
    openInterestValue:"7802400",fundingRate:"-0.00002",
  }]},
});
test("Hyperliquid metadata index matches its own asset context, including negative funding",()=>{
  const row=parseHyperliquidDerivatives(hyper(),"BTC",now);
  assert.equal(row?.venue,"Hyperliquid");
  assert.equal(row?.openInterestNotional,6_500_000);
  assert.equal(row?.fundingRate,-0.00005);
  assert.equal(row?.timeProvenance,"RECEIVED");
  assert.equal(row?.fundingPeriod,"1h");
  assert.equal(parseHyperliquidDerivatives(hyper(),"DOGE",now),null);
  const broken=hyper(); broken[1][1].markPx="-1";
  assert.equal(parseHyperliquidDerivatives(broken,"BTC",now),null);
});
test("Binance exact USDT identity and two independent exchange timestamps",()=>{
  const row=parseBinanceDerivatives(binPrem(),binOi(),"BTC",now);
  assert.equal(row?.venue,"Binance");
  assert.equal(row?.openInterestNotional,16_248_825);
  assert.equal(row?.fundingPeriod,"VENUE_DEFINED");
  assert.equal(row?.timeProvenance,"EXCHANGE");
  assert.equal(parseBinanceDerivatives({...binPrem(),symbol:"ETHUSDT"},binOi(),"BTC",now),null);
  assert.equal(parseBinanceDerivatives({...binPrem(),time:now-300000},binOi(),"BTC",now),null);
  assert.equal(parseBinanceDerivatives(binPrem(),{...binOi(),time:now+300000},"BTC",now),null);
});
test("Bybit uses venue-reported quote OI not a fabricated standard contract multiplier",()=>{
  const row=parseBybitDerivatives(bybit(),"BTC",now);
  assert.equal(row?.venue,"Bybit");
  assert.equal(row?.openInterestNotional,7802400);
  assert.equal(row?.fundingRate,-0.00002);
  assert.equal(parseBybitDerivatives({...bybit(),retCode:10001},"BTC",now),null);
  const wrong=bybit();wrong.result.list[0].symbol="ETHUSDT";
  assert.equal(parseBybitDerivatives(wrong,"BTC",now),null);
  assert.equal(parseBybitDerivatives({...bybit(),time:now-300000},"BTC",now),null);
});
test("client validates source/identity/replay/authorization and never accepts a forged venue",()=>{
  const row=parseHyperliquidDerivatives(hyper(),"BTC",now);
  const envelope={kind:"VETO_DERIVATIVES_V1",symbol:"BTC",checkedAt:now,
    rows:[row],unavailable:["Binance","Bybit"],tradingAuthorized:false,replayEvidence:false};
  assert.equal(parseDerivativesEnvelope(envelope,"BTC",now)?.rows.length,1);
  assert.equal(parseDerivativesEnvelope({...envelope,symbol:"ETH"},"BTC",now),null);
  assert.equal(parseDerivativesEnvelope({...envelope,tradingAuthorized:true},"BTC",now),null);
  assert.equal(parseDerivativesEnvelope({...envelope,replayEvidence:true},"BTC",now),null);
  assert.equal(parseDerivativesEnvelope({...envelope,checkedAt:now-300000},"BTC",now),null);
  assert.equal(parseDerivativesEnvelope({...envelope,rows:[{...row,venue:"Binance"}]},"BTC",now),null);
  assert.equal(parseDerivativesEnvelope({...envelope,rows:[row,row]},"BTC",now),null);
});
test("read-only collector fails closed per venue; never invents cross-exchange values",async()=>{
  const called=[];
  const fakeFetch=async(url,init)=>{
    called.push({url,method:init?.method??"GET"});
    if(url==="https://api.hyperliquid.xyz/info")
      return Response.json(hyper());
    return new Response("Unavailable",{status:503,headers:{"content-type":"application/json"}});
  };
  const result=await collectVetoDerivatives("BTC",now,fakeFetch);
  assert.deepEqual(result.rows.map(r=>r.venue),["Hyperliquid"]);
  assert.deepEqual(result.unavailable,["Binance","Bybit"]);
  assert.equal(result.tradingAuthorized,false);
  assert.equal(result.replayEvidence,false);
  assert.equal(called.length,7,"one bounded retry per temporary 503 exchange failure");
  assert.equal(parseDerivativesEnvelope(result,"BTC",Date.now())?.rows.length,1);
  await assert.rejects(()=>collectVetoDerivatives("@3",now,fakeFetch),/UNSUPPORTED/);
});
test("temporary gateway failures retry once and recover verified source values",async()=>{
  let tries=0;
  const fake=async(url,init)=>{
    if(url!=="https://api.hyperliquid.xyz/info")return Response.json({});
    tries++;
    if(tries===1)return new Response("temporary",{status:503});
    return Response.json(hyper());
  };
  const result=await collectVetoDerivatives("BTC",Date.now(),fake,["Hyperliquid"]);
  assert.equal(tries,2);
  assert.deepEqual(result.rows.map(row=>row.venue),["Hyperliquid"]);
  assert.deepEqual(result.unavailable,["Binance","Bybit"]);
});
test("gates: no live orders; server multi-venue data needs explicit rights approval",()=>{
  const route=readFileSync(new URL("../src/routes/api.charts-derivatives.ts",import.meta.url),"utf8");
  const ui=readFileSync(new URL("../src/components/charts/veto-live-market-strip.tsx",import.meta.url),"utf8");
  assert.match(route,/VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED/);
  assert.match(route,/collectVetoDerivatives/);
  assert.match(ui,/VetoDerivativesPanel/);
  assert.match(ui,/Suspense/);
});

test("funding signs are explanatory context only; never compare absolute periods",()=>{
  const hl=parseHyperliquidDerivatives(hyper(),"BTC",now);
  const bn=parseBinanceDerivatives(binPrem(),binOi(),"BTC",now);
  const by=parseBybitDerivatives(bybit(),"BTC",now);
  assert.equal(summarizeVetoFunding({rows:[hl],unavailable:["Binance","Bybit"]},now).state,"SINGLE");
  assert.equal(summarizeVetoFunding({rows:[hl,bn,by],unavailable:[]},now).state,"DIVERGENT");
  assert.equal(summarizeVetoFunding({rows:[bn,{...by,fundingRate:0.00001}],unavailable:["Hyperliquid"]},now).state,"POSITIVE");
  assert.equal(summarizeVetoFunding({rows:[{...hl,observedAt:now-300000}],unavailable:["Binance","Bybit"]},now).state,"WITHHELD");
});

test("panel retires stale/offline receipts, not indefinitely live market facts",()=>{
  const ui=readFileSync(new URL("../src/components/charts/veto-derivatives-panel.tsx",import.meta.url),"utf8");
  assert.match(ui,/parseDerivativesEnvelope\(state\.result, symbol, clock\)/);
  assert.match(ui,/addEventListener\("offline", offline\)/);
});
