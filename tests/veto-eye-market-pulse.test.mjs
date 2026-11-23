import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeMarketPulse} from "../src/domain/eye-market-pulse.ts";

const now=Date.parse("2026-11-23T03:00:00.000Z");
const mark=(symbol,change24hPct,volume24hUsd)=>({
  symbol,markPx:symbol==="BTC"?59000:1900,change24hPct,volume24hUsd,
  openInterestUsd:25000000,fundingRate:0.00012,
  realizedVol24hPct:null,priceObservedAt:now-20000,volObservedAt:null
});
const market={
  source:"Hyperliquid",observedAt:now-20000,status:"READY",upstreamStatus:"CURRENT",
  markets:[mark("BTC",-2,90000000),mark("ETH",-1,60000000),mark("SOL",1,50000000)],
  disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"
};
const headline=(id,title,topic,assets=[],url="https://example.org/news/"+id,age=60000)=>({
  id,title,topic,assets,url,source:"Publisher",language:"English",publishedAt:now-age
});
const context={
  asOf:now-15000,
  news:[
    headline("btc","Bitcoin ETF records outflows","CRYPTO",["BTC"]),
    headline("macro","Federal Reserve interest rate decision","MACRO",["BTC","USD"]),
    headline("oil","Oil supply disruption prompts inflation concern","ENERGY",["OIL"]),
    headline("bad","Bitcoin guaranteed trading signal","CRYPTO",["BTC"],"javascript:alert(1)"),
    headline("old","Bitcoin old story","CRYPTO",["BTC"],"https://example.org/old",3*86400000)
  ],
  social:[],sentiment:null,
  sources:{news:"READY",social:"EMPTY",sentiment:"EMPTY",x:"NOT_CONNECTED"}
};

test("Pulse separates asset mention from macro topical assignment",()=>{
  const pulse=buildEyeMarketPulse(market,"ready",context,"ready","BTC",now);
  assert.equal(pulse.status,"OBSERVED");
  assert.equal(pulse.snapshot?.markPx,59000);
  assert.equal(pulse.asOf,now-20000);
  assert.equal(pulse.evidence.length,3);
  assert.equal(pulse.directCount,1);
  assert.equal(pulse.contextualCount,2);
  assert.equal(pulse.evidence[0].id,"btc");
  assert.equal(pulse.evidence[1].relation,"BROAD_MARKET_CONTEXT");
  assert.ok(pulse.paths.some(p=>p.topic==="MACRO"));
  assert.ok(pulse.paths.every(p=>p.stepsEn.some(s=>s.includes("?"))));
});

test("Cross-market snapshot only compares observed same-venue 24-hour moves",()=>{
  const pulse=buildEyeMarketPulse(market,"ready",context,"ready","BTC",now);
  assert.deepEqual(pulse.peers.map(p=>p.symbol),["ETH","SOL"]);
  assert.deepEqual(pulse.divergentPeers,["SOL"]);
  assert.equal(pulse.peers.find(p=>p.symbol==="ETH")?.change24hPct,-1);
});

test("No invented prices, impact links or peers during market outages",()=>{
  const failed=buildEyeMarketPulse(market,"error",context,"ready","BTC",now);
  assert.equal(failed.status,"UNAVAILABLE");
  assert.equal(failed.snapshot,null);
  assert.equal(failed.peers.length,0);
  assert.equal(failed.divergentPeers.length,0);
  const stale=buildEyeMarketPulse({...market,observedAt:now-400000},"ready",context,"ready","BTC",now);
  assert.equal(stale.status,"STALE");
  assert.equal(stale.snapshot,null);
  const cached=buildEyeMarketPulse({...market,upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE",status:"PARTIAL"},"ready",context,"ready","BTC",now);
  assert.equal(cached.status,"CACHED");
  assert.equal(cached.snapshot,null);
  const unlisted=buildEyeMarketPulse(market,"ready",context,"ready","UNKNOWN",now);
  assert.equal(unlisted.snapshot,null);
});

test("Unverified, stale or unsafe source items never enter a source-backed explanation",()=>{
  const pulse=buildEyeMarketPulse(market,"ready",context,"stale","BTC",now);
  assert.equal(pulse.evidence.length,0);
  assert.equal(pulse.newsAsOf,null);
  const staleFetch=buildEyeMarketPulse(market,"ready",
    {...context,asOf:now-1800000},"ready","BTC",now);
  assert.equal(staleFetch.evidence.length,0);
  const fresh=buildEyeMarketPulse(market,"ready",context,"ready","BTC",now);
  assert.ok(fresh.evidence.every(p=>p.url.startsWith("https://")));
  assert.ok(!fresh.evidence.some(p=>p.id==="bad"||p.id==="old"));
});

test("Headline broad crypto topic does not create explicit asset attribution",()=>{
  const c={...context,news:[headline("crypto","Cryptocurrency market commentary","CRYPTO",["BTC","ETH"])]};
  const pulse=buildEyeMarketPulse(market,"ready",c,"ready","BTC",now);
  assert.equal(pulse.evidence.length,0);
  assert.equal(pulse.directCount,0);
});

test("Eye Lite mounts the source-first workspace without affecting existing terminal",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const page=read("src/components/charts/veto-eye-lite.tsx");
  const card=read("src/components/charts/veto-eye-market-pulse.tsx");
  const css=read("src/components/charts/veto-eye-market-pulse.css");
  assert.match(page,/VetoEyeMarketPulse/);
  assert.match(page,/href="#eye-pulse"/);
  assert.match(card,/buildEyeMarketPulse/);
  assert.match(card,/rel="noopener noreferrer"/);
  assert.match(card,/onInspect\(item\.id\)/);
  assert.match(card,/Hyperliquid|HYPERLIQUID/);
  assert.match(css,/@media\(max-width:580px\)/);
  assert.doesNotMatch(page+card+css,/placeOrder|SUPABASE_SERVICE_ROLE|guaranteed profit|Math\.random/);
});
