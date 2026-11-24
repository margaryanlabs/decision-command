import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {binanceSpotRetrySeconds,parseHelixInstruments} from "../src/domain/veto-helix-market-universe.ts";
const read=p=>readFileSync(p,"utf8");
const route=read("src/routes/helix-private.tsx");
const research=read("src/components/charts/veto-helix-research-evidence.tsx");
const market=read("src/components/charts/veto-helix-market-universe.tsx");
const server=read("src/lib/veto-helix-market-universe.server.ts");
const art=read("src/components/charts/veto-helix-visual-art-v246.tsx");
const css=read("src/components/charts/veto-helix-v248-showcase.css");
const member=read("src/components/charts/veto-helix-member-journey-v241.tsx");
const browser=read("tests/veto-helix-private-browser-release.mjs");

test("V248 preserves sourced historic data without negative wall-of-text in marketing",()=>{
  assert.equal(research.split("674,802,060").length>=2,true);
  assert.ok(research.includes("10 October 2026"));
  assert.ok(research.includes('className="vhe-scale-provenance"'));
  assert.ok(research.includes("Independent reconciliation"));
  assert.ok(!research.includes('className="vhe-scale-caption vhe-scale-safe"'));
  assert.ok(!research.includes('className="vhe-evidence-note"'));
  assert.ok(research.includes("Four research datasets:"));
  assert.ok(!route.includes("Каждое звено подтверждается собственным источником"));
  assert.ok(route.includes("Каталог инструментов")===false);
  assert.ok(member.includes("Откройте возможности HELIX Private"));
  assert.ok(member.includes('result["helixGranted"] ? "member" : "nonmember"'));
});
test("V248 Binance Spot is recovered ONLY through official same-venue public endpoints",()=>{
  assert.ok(server.includes('venue==="binance"&&segment==="spot"'));
  assert.ok(server.includes("https://data-api.binance.vision/api/v3/exchangeInfo"));
  assert.ok(server.includes('BINANCE_SPOT_QUERY="?showPermissionSets=false&symbolStatus=TRADING"'));
  assert.ok(server.includes("const MAX_BYTES=32*1024*1024"),
    "Binance full official metadata must fit the bounded response limit");
  assert.ok(server.includes("AbortSignal.timeout(15_000)"));
  assert.ok(server.includes("fixedEndpoint(venue,segment,cursor)"));
  assert.ok(server.includes('if(!confirmed)throw Error("EXCHANGE_METADATA_UNAVAILABLE")'));
  assert.ok(server.includes("parseHelixInstruments(venue,segment,raw)"));
  assert.ok(!server.includes("api.bybit.com/v5/market") || server.includes('if(venue==="bybit")'));
  assert.ok(server.includes("liveExecutionAuthorized:false"));
  assert.ok(!server.includes("apiSecret")&&!server.includes("privateKey"));
});
test("V248 market recovery never swaps venue without user action",()=>{
  assert.ok(market.includes('status==="failed"&&<section className="vh248-market-recovery"'));
  assert.ok(market.includes("venues.filter(v=>v.id!==venue)"));
  assert.ok(market.includes('setVenue(v.id);setSegment("spot")'));
  assert.ok(market.includes('onClick={()=>setRevision(n=>n+1)}'));
  assert.ok(market.includes("setAppendIssue(true)"));
  assert.ok(!market.includes('catch{if(!abort.signal.aborted)setStatus("failed");}'));
  assert.ok(market.includes("new Date(result.observedAt)"));
  assert.ok(market.includes("selected?helixExecutionPath(selected):null"));
  assert.ok(market.includes('(x as HelixInstrument).liveExecutionGrant===false'));
  assert.ok(market.includes('className="vh248-market-terms"'));
});

test("Binance Spot catalogue waits through the exchange's rate-limit window",()=>{
  assert.equal(binanceSpotRetrySeconds(418,"258000"),258000);
  assert.equal(binanceSpotRetrySeconds(429,"35"),35);
  assert.equal(binanceSpotRetrySeconds(418,null),120);
  assert.equal(binanceSpotRetrySeconds(429,"invalid"),60);
  assert.equal(binanceSpotRetrySeconds(503,"10"),null);
  assert.match(server,/response\.headers\.get\("retry-after"\)/);
  assert.match(server,/binanceRetryUntil\.set\(binanceSegment,/);
  assert.ok(server.includes('if(Date.now()<retryUntil()||/^UPSTREAM_HTTP_(401|403|451)$/.test(message))break;'));
});
test("V248 retains strict false execution grant in metadata parser",()=>{
 const rows=parseHelixInstruments("binance","spot",{symbols:[
  {symbol:"BTCUSDT",status:"TRADING",isSpotTradingAllowed:true,
   baseAsset:"BTC",quoteAsset:"USDT",filters:[]},
  {symbol:"SUSPENDED",status:"BREAK",baseAsset:"SUS",quoteAsset:"USDT",filters:[]},
 ]});
 assert.equal(rows.length,1);
 assert.equal(rows[0].symbol,"BTCUSDT");
 assert.equal(rows[0].liveExecutionGrant,false);
});
test("V248 premium branded motion is decorative and reduced-motion safe",()=>{
 assert.ok(art.includes('className="vh248-orbit-motion"'));
 assert.ok(art.includes('className="vh248-sphere"'));
 assert.ok(art.includes('className="vh248-mesh-light"'));
 assert.ok(css.includes("@keyframes vh248-orbit"));
 assert.ok(css.includes("@keyframes vh248-float"));
 assert.ok(css.includes("prefers-reduced-motion:no-preference"));
 assert.ok(css.includes("prefers-reduced-motion:reduce"));
 assert.ok(css.includes("animation:none!important"));
 assert.ok(css.includes("#681A2B"));
 assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
 assert.ok(!/#[a-f0-9]*(?:ff69b4|ec4899|a855f7)/i.test(css));
 assert.doesNotMatch(art,/Math.random|Date.now|fetch\(|placeOrder/);
});
test("V248 real browser acceptance covers Discover, Paper and explicit failed venue recovery",()=>{
 assert.ok(browser.includes('".vh248-market-recovery"'));
 assert.ok(browser.includes('page.unroute("**/api/helix-market-universe?*"'));
 assert.ok(browser.includes("no false Binance results"));
 assert.ok(route.includes('data-helix-showcase-v248'));
 assert.ok(route.includes('veto-helix-v248-showcase.css'));
 assert.ok(route.includes('<HelixResearchScale ru={ru}/>'));
 assert.ok(route.includes('<VetoLiveBotControls ru={ru} helix focusRisk/>'));
 assert.ok(!route.includes("submitChartsSpotIntent"));
});
