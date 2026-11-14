import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {realizedHourlyVol24h,EYE_MARKETS,EYE_UNIVERSE_LIMIT,selectEyeMarketUniverse,eyePrice,eyeMarketNameSafe} from "../src/domain/eye-lite-market.ts";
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
 assert.match(page,/marketReport=\{marketReport\}/);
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
 assert.match(ui,/Все рынки и поиск/);
 assert.match(ui,/type="search"/);
 assert.match(ui,/favorites/);
 assert.match(ui,/gainers/);
 assert.match(ui,/losers/);
 assert.match(ui,/aria-pressed=\{favorites\.includes\(item\.symbol\)\}/);
 assert.match(server,/selectEyeMarketUniverse/);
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
 assert.match(hook,/const lastGood=report\.upstreamStatus/);
 assert.match(hook,/Cached observation · source unavailable/);
 assert.doesNotMatch(adapter,/Math\.random\(\)|mockPrice|fakeQuote/);
});
