import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {realizedHourlyVol24h,EYE_MARKETS,EYE_UNIVERSE_LIMIT,selectEyeMarketUniverse,eyePrice,eyeMarketNameSafe,parseVerifiedEyeMarketReport,eyeMarketObservationLabel,eyeMarketObservationState} from "../src/domain/eye-lite-market.ts";
import {buildEyeMarketSourceReport} from "../src/domain/eye-market-source-receipt.server.ts";
import {createHash} from "node:crypto";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const HOUR=3_600_000;
test("realized volatility uses only 25 closed contiguous hourly bars with no look-ahead",()=>{
 const initial=Date.parse("2026-11-10T00:00:00Z");
 const bars=Array.from({length:25},(_,i)=>({t:initial+i*HOUR,T:initial+(i+1)*HOUR-1,c:100*Math.pow(1.01,i)}));
 const now=initial+25*HOUR+10_000;
 const value=realizedHourlyVol24h(bars,now);
 assert.ok(value!==null&&Math.abs(value-100*Math.sqrt(24)*Math.log(1.01))<1e-6);
 assert.equal(realizedHourlyVol24h(bars.slice(1),now),null,"24 closes insufficient for 24 returns");
 assert.equal(realizedHourlyVol24h([...bars.slice(0,15),...bars.slice(16)],now),null,"gap invalidates sample");
 assert.equal(realizedHourlyVol24h(bars,now-3*HOUR),null,"future closes cannot be used");
 assert.equal(realizedHourlyVol24h(bars,now+3*HOUR),null,"stale window cannot be used");
 assert.equal(realizedHourlyVol24h([...bars,{t:initial+25*HOUR,T:initial+26*HOUR-1,c:999}],now),value,
  "unclosed current candle must not be used");
});
test("public market contract is bounded, real and never fabricates values",()=>{
 const adapter=read("src/lib/eye-lite-market.server.ts");
 const route=read("src/routes/api.eye-lite-market.tsx");
 const hook=read("src/components/charts/veto-eye-market-lens.tsx");
 assert.deepEqual(EYE_MARKETS,["BTC","ETH","SOL","HYPE","XRP","DOGE","BNB","SUI"]);
 assert.match(adapter,/api\.hyperliquid\.xyz\/info/);
 assert.match(adapter,/metaAndAssetCtxs/);
 assert.match(adapter,/candleSnapshot/);
 assert.match(adapter,/interval:"1h"/);
 assert.match(adapter,/CACHE_MS=90000/);
 assert.match(adapter,/AbortSignal\.timeout\(TIMEOUT\)/);
 assert.match(adapter,/realizedVol24hPct:vol/);
 assert.match(adapter,/status:"UNAVAILABLE"/);
 assert.match(route,/createFileRoute\("\/api\/eye-lite-market"\)/);
 assert.match(hook,/fetch\("\/api\/eye-lite-market"/);
 assert.doesNotMatch(adapter,/Math\.random|faker|mockPrice|SUPABASE_SERVICE_ROLE|apiSecret|openai/i);
});
test("globally geolocated pins are reference-only, and market lens is not a fake geolocation",()=>{
 const world=read("src/components/world/veto-world-eye.tsx");
 const page=read("src/components/charts/veto-eye-lite.tsx");
 const css=read("src/components/charts/veto-eye-v5.css");
 assert.match(world,/VetoEyeMarketLens/);
 assert.match(world,/VetoEyeHubLens/);
 assert.match(world,/roleRu/);
 assert.match(world,/links>=6/);
 assert.match(world,/not capital flow|never evidence of cash movement/i);
 assert.match(page,/VetoEyeMarketBar/);
 // Digital asset observations remain in the market tape, not on geographic pins.
  assert.match(page,/<VetoEyeMarketBar\s+report=\{marketReport\}/);
  assert.match(page,/<VetoEyeWorldBrief[^>]*market=\{marketReport\}/);
  const globe=page.match(/<VetoWorldEye\b[\s\S]*?\/>/)?.[0];
  assert.ok(globe,"Global map must remain mounted");
  assert.match(globe,/context=\{liveContext\}/);
  assert.doesNotMatch(globe,/marketReport=/,"Venue quotes must not be shown as geographic evidence");
 assert.match(page,/selectedMarket=\{selectedMarket\}/);
 assert.match(css,/\.vel-shell \.vel-context-top>article/);
 assert.match(css,/background:#080809!important/);
 assert.match(css,/@media\(max-width:610px\)/);
 assert.match(css,/\.vel-market-lens/);
});

test("expanded Eye Lite universe is sourced, capped and sorted by actual turnover",()=>{
 const names=["BTC","ETH","SOL","HYPE","XRP","DOGE","BNB","SUI",...Array.from({length:80},(_,i)=>"T"+i)];
 const universe=[...names.map(name=>({name})),{name:"invalid coin @example"}];
 const contexts=names.map((name,i)=>({
  markPx:i===30?"0.00001234":String(i+1),
  prevDayPx:String(i+1),dayNtlVlm:String(1000000+i*100000),
  openInterest:"100",funding:"0.0001"
 })).concat([{markPx:"5",prevDayPx:"5",dayNtlVlm:"999999999",openInterest:"5",funding:"0"}]);
 const result=selectEyeMarketUniverse(universe,contexts,Date.parse("2026-11-12T14:00:00Z"));
 assert.equal(result.length,EYE_UNIVERSE_LIMIT);
 assert.deepEqual(result.slice(0,8).map(x=>x.symbol),EYE_MARKETS);
 assert.ok(result.every(x=>x.realizedVol24hPct===null),"unrequested volatility remains explicitly unknown");
 assert.ok(result.every(x=>Number.isFinite(x.volume24hUsd)&&x.volume24hUsd>=0));
 assert.equal(result.some(x=>x.symbol==="invalid coin @example"),false);
 assert.equal(selectEyeMarketUniverse([],[],Date.now()).length,0);
 assert.equal(eyeMarketNameSafe("BTC"),true);
 assert.equal(eyeMarketNameSafe("@unsafe"),false);
 assert.notEqual(eyePrice(0.00001234,false),"0");
 assert.notEqual(eyePrice(0.00001234,false),"0.00");
});
test("expanded market browser is usable and selected vol is bounded on demand",()=>{
 const ui=read("src/components/charts/veto-eye-market-lens.tsx");
 const server=read("src/lib/eye-lite-market.server.ts");
 const route=read("src/routes/api.eye-lite-market.tsx");
 const page=read("src/components/charts/veto-eye-lite.tsx");
 const brief=read("src/components/charts/veto-eye-trader-brief.tsx");
 const css=read("src/components/charts/veto-eye-market-directory.css");
 assert.match(ui,/Открыть сканер рынков/);
 assert.match(ui,/type="search"/);
 assert.match(ui,/favorites/);
 assert.match(ui,/gainers/);
 assert.match(ui,/losers/);
 assert.match(ui,/aria-pressed=\{favorites\.includes\(item\.symbol\)\}/);
 const receipt=read("src/domain/eye-market-source-receipt.server.ts");
 assert.match(server,/report=buildEyeMarketSourceReport\(payload\.text,payload\.requestedAt,payload\.receivedAt\)/);
 assert.match(receipt,/selectEyeMarketUniverse\(raw\[0\]\.universe,raw\[1\],receivedAt\)/);
 assert.match(receipt,/parseVerifiedEyeMarketReport\(report,receivedAt\)/);
 assert.match(server,/loadVolatility\(selected\)/);
 assert.match(server,/pendingVolatility/);
 assert.match(server,/CACHE_MS=90000/);
 assert.match(route,/searchParams\.get\("symbol"\)/);
 assert.match(page,/useEyeLiteMarketReport\(selectedMarket\)/);
 assert.match(brief,/availableSymbols\.map/);
 assert.match(css,/scroll-snap-type:x proximity/);
 assert.match(css,/@media\(max-width:680px\)/);
 assert.doesNotMatch(ui+server,/Math\.random|fakePrice|mockQuotes|placeOrder|service_role/i);
});


test("hosted market source receipt preserves bounded selection and unknown volatility",()=>{
 const now=Date.parse("2026-11-12T14:00:00Z");
 const names=[...EYE_MARKETS,...Array.from({length:80},(_,i)=>"T"+i)];
 const universe=names.map(name=>({name}));
 const contexts=names.map((_,i)=>({markPx:String(i+1),prevDayPx:String(i+1),dayNtlVlm:String(1000000+i*100000),openInterest:"100",funding:"0.0001"}));
 const text=JSON.stringify([{universe},contexts]);
 const report=buildEyeMarketSourceReport(text,now-100,now);
 assert.ok(report);
 assert.deepEqual(report.markets,selectEyeMarketUniverse(universe,contexts,now));
 assert.equal(report.markets.length,EYE_UNIVERSE_LIMIT);
 assert.ok(report.markets.every(m=>m.realizedVol24hPct===null&&m.volObservedAt===null));
 assert.equal(report.sourceReceipt.selectedCount,EYE_UNIVERSE_LIMIT);
 assert.equal(report.sourceReceipt.decodedTextSha256,createHash("sha256").update(text,"utf8").digest("hex"));
 assert.equal(report.sourceReceipt.providerAttested,false);
 assert.equal(report.sourceReceipt.rightsStatus,"UNREVIEWED");
 assert.equal(parseVerifiedEyeMarketReport(report,now),report);
 assert.equal(buildEyeMarketSourceReport(text,now-6501,now),null);
 assert.equal(buildEyeMarketSourceReport("bad",now-100,now),null);
});

test("Eye tape and volatility enrichments settle independently",()=>{
 const adapter=read("src/lib/eye-lite-market.server.ts");
 const hook=read("src/components/charts/veto-eye-market-lens.tsx");
 const reportType=read("src/domain/eye-lite-market.ts");
 const start=adapter.indexOf("async function baseMarketReport");
 const end=adapter.indexOf("async function getBase",start);
 assert.ok(start>=0&&end>start);
 const base=adapter.slice(start,end);
 assert.match(base,/metaAndAssetCtxs/);
 assert.doesNotMatch(base,/await loadVolatility|await Promise\.all/,
   "Optional per-symbol volatility must not block price/funding/OI tape");
 assert.match(adapter,/void loadVolatility\(m\.symbol\)/);
 assert.match(adapter,/void loadVolatility\(selected\)/);
 assert.match(hook,/enrichmentRetried/);
 assert.match(hook,/clearTimeout\(enrichmentTimer\)/);
 assert.match(reportType,/upstreamStatus\?/);
});

test("Eye last-good snapshot is bounded and never presented as newly sourced",()=>{
 const adapter=read("src/lib/eye-lite-market.server.ts");
 const hook=read("src/components/charts/veto-eye-market-lens.tsx");
 assert.match(adapter,/LAST_GOOD_MS=180000/);
 assert.match(adapter,/previous\.until>Date\.now\(\)/);
 assert.match(adapter,/LAST_GOOD_UPSTREAM_UNAVAILABLE/);
 assert.match(adapter,/\.\.\.previous\.value,status:"PARTIAL"/);
 assert.match(adapter,/if\(!base\.markets\.length\|\|base\.upstreamStatus===/);
 assert.match(adapter,/const until=report\.upstreamStatus/);
 assert.match(hook,/eyeMarketObservationState\(report,marketState,Date\.now\(\)\)/);
 assert.match(hook,/eyeMarketObservationLabel\(observationState,ru\)/);
 assert.doesNotMatch(adapter,/Math\.random\(\)|mockPrice|fakeQuote/);
});
test("market tape and selected asset use the same quote freshness and outage labels",()=>{
 const now=Date.parse("2026-11-20T08:00:00Z");
 const report={observedAt:now,status:"READY",upstreamStatus:"CURRENT"};
 assert.equal(eyeMarketObservationState(report,"loading",now),"loading");
 assert.equal(eyeMarketObservationState(report,"error",now),"offline");
 assert.equal(eyeMarketObservationState(report,"ready",now),"recent");
 assert.equal(eyeMarketObservationState({...report,status:"PARTIAL"},"ready",now),"partial");
 assert.equal(eyeMarketObservationState(report,"ready",now+180_001),"stale");
 assert.equal(eyeMarketObservationState(report,"ready",now-60_001),"stale");
 const cached=eyeMarketObservationState({...report,upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"},"ready",now);
 assert.equal(cached,"cached");
 assert.equal(eyeMarketObservationLabel(cached,false),"Cached observation · source unavailable");
 assert.equal(eyeMarketObservationLabel(cached,true),"Сохранённый снимок · источник недоступен");
});

test("Eye Lite accepts only coherent, source-identified, finite exchange snapshots",()=>{
 const now=Date.parse("2026-11-18T04:00:00.000Z");
 const quote={symbol:"BTC",markPx:92345.12,change24hPct:-1.23,volume24hUsd:800000000,
  openInterestUsd:90000000,fundingRate:-0.0001,realizedVol24hPct:null,
  priceObservedAt:now,volObservedAt:null};
 const report={source:"Hyperliquid",observedAt:now,status:"PARTIAL",upstreamStatus:"CURRENT",
  markets:[quote],disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
 assert.deepEqual(parseVerifiedEyeMarketReport(report,now),report);
 assert.deepEqual(parseVerifiedEyeMarketReport({...report,markets:[{...quote,
  realizedVol24hPct:3.25,volObservedAt:now}]},now),
  {...report,markets:[{...quote,realizedVol24hPct:3.25,volObservedAt:now}]});
 for(const corrupt of [
  null,[],{...report,source:"FakeEx"},{...report,status:"LIVE"},
  {...report,observedAt:now+300000},{...report,disclosure:"verified alpha"},
  {...report,markets:null},{...report,markets:[null]},
  {...report,markets:[{...quote,markPx:NaN}]},
  {...report,markets:[{...quote,markPx:-1}]},
  {...report,markets:[{...quote,volume24hUsd:"800000000"}]},
  {...report,markets:[{...quote,openInterestUsd:-1}]},
  {...report,markets:[{...quote,change24hPct:Infinity}]},
  {...report,markets:[{...quote,priceObservedAt:now+1}]},
  {...report,markets:[{...quote,volObservedAt:now}]},
  {...report,markets:[{...quote,realizedVol24hPct:1.5,volObservedAt:null}]},
  {...report,markets:[{...quote,symbol:"BTC<svg>"}]},
  {...report,markets:[quote,quote]},
  {...report,markets:Array.from({length:EYE_UNIVERSE_LIMIT+1},(_,i)=>({...quote,symbol:"T"+i}))},
 ]) assert.equal(parseVerifiedEyeMarketReport(corrupt,now),null,
    "malformed market JSON must not be rendered as an observed quote");
});
test("Eye Lite outage cannot invent a current exchange observation timestamp",()=>{
 const now=Date.parse("2026-11-18T04:00:00.000Z");
 const disclosure="mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive";
 const offline={source:"Hyperliquid",observedAt:0,status:"UNAVAILABLE",markets:[],disclosure};
 assert.deepEqual(parseVerifiedEyeMarketReport(offline,now),offline);
 assert.equal(parseVerifiedEyeMarketReport({...offline,observedAt:now},now),null);
 assert.equal(parseVerifiedEyeMarketReport({...offline,markets:[{}]},now),null);
 assert.equal(parseVerifiedEyeMarketReport({...offline,upstreamStatus:"CURRENT"},now),null);
 const server=read("src/lib/eye-lite-market.server.ts");
 assert.match(server,/observedAt:0,status:"UNAVAILABLE"/);
 assert.match(server,/LAST_GOOD_UPSTREAM_UNAVAILABLE/);
 assert.match(server,/return \{\.\.\.previous\.value,status:"PARTIAL"/);
});
test("Eye Lite network failures never turn old quotes into fresh ones",()=>{
 const ui=read("src/components/charts/veto-eye-market-lens.tsx");
 assert.match(ui,/parseVerifiedEyeMarketReport\(raw\)/);
 assert.match(ui,/AbortSignal\.any\(\[request\.signal,AbortSignal\.timeout\(8500\)\]\)/);
 assert.match(ui,/const age=prior\?Date\.now\(\)-prior\.observedAt:Infinity/);
 assert.match(ui,/age>=-60_000&&age<=180_000/);
 assert.match(ui,/setReport\(\{\.\.\.prior,status:"PARTIAL",upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"\}\)/);
 assert.match(ui,/if\(result\.upstreamStatus==="CURRENT"\)lastVerified\.current=result/);
 assert.match(ui,/if\(result\.status==="UNAVAILABLE"\)\{recover\(\);return;\}/);
 assert.match(ui,/if\(active&&document\.visibilityState==="visible"\)void load\(\)/);
 assert.match(ui,/\}catch\{recover\(\);\}/);
 assert.doesNotMatch(ui,/const result=raw as EyeMarketReport/);
});
