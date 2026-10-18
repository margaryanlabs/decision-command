import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  scanMarketDiscovery, DISCOVERY_MARKET_SYMBOLS, DISCOVERY_WATCH_SYMBOLS,
  DISCOVERY_MODEL_VERSION, robustDeviation, medianFinite,
} from "../src/domain/market-discovery.ts";

const now = Date.parse("2026-10-18T15:00:00Z");
const standard = (symbol, changes = {}) => ({
  symbol,
  price: 100,
  change24h: 0.1,
  volume24h: 10_000_000,
  openInterest: 5_000_000,
  fundingRate: 0.00002,
  volatilityScore: 0, liquidityScore: 0, momentumScore: 0,
  smartMoneyScore: 0, opportunityScore: 0,
  provenance: {
    source: "HYPERLIQUID",
    observed: ["price", "change24h", "volume24h", "openInterest", "fundingRate"],
    derived: ["momentumScore"],
    observedAt: now - 1000, priceObservedAt: now - 1000,
  },
  ...changes,
});
const peerSymbols = ["BTC","ETH","SOL","BNB","XRP","ADA","HYPE","UNI","NEAR"];
const peers = () => peerSymbols.map((symbol, i) => standard(symbol,{
  change24h: [0, .2, -.1, 0, .3, -.2, .15, -.3, .1][i],
}));

test("watch-only symbols expand market observation, NOT trade admission authority", () => {
  const admission = readFileSync(new URL("../src/domain/instrument-identity.ts", import.meta.url), "utf8");
  assert.equal(DISCOVERY_MARKET_SYMBOLS.length, new Set(DISCOVERY_MARKET_SYMBOLS).size);
  assert.equal(DISCOVERY_MARKET_SYMBOLS.length, 30);
  assert.ok(DISCOVERY_WATCH_SYMBOLS.includes("HYPE"));
  assert.doesNotMatch(admission, /"HYPE"/);
  assert.equal(DISCOVERY_MODEL_VERSION, "veto-cross-section-observation-v1");
});

test("robust scanner finds actual extreme observations with source-backed metrics", () => {
  const input = peers();
  input[0] = standard("BTC", { change24h: 11 });
  input[1] = standard("ETH", { fundingRate: 0.0009 });
  input[2] = standard("SOL", { volume24h: 30_000_000 });
  const scan = scanMarketDiscovery(input, "POLLING", now, peerSymbols);
  assert.equal(scan.status, "OBSERVING");
  assert.equal(scan.verified, input.length);
  assert.ok(scan.observations.some(x => x.symbol === "BTC" && x.pattern === "PRICE_DISLOCATION"));
  assert.ok(scan.observations.some(x => x.symbol === "ETH" && x.pattern === "FUNDING_PRESSURE"));
  assert.ok(scan.observations.some(x => x.symbol === "SOL" && x.pattern === "HIGH_TURNOVER"));
  for (const result of scan.observations) {
    assert.equal(result.researchOnly, true);
    assert.equal(result.source, "HYPERLIQUID");
    assert.ok(result.robustDeviation !== Infinity);
    assert.equal(result.contextAgeMs, 1000);
    assert.equal(result.observedAt, now - 1000);
    assert.equal(result.id, "veto-cross-section-observation-v1:" + result.symbol + ":" + result.pattern);
  }
});

test("missing peer set does not manufacture a cross-sectional outlier", () => {
  assert.equal(scanMarketDiscovery([], "LIVE", now, peerSymbols).status, "INSUFFICIENT");
  assert.equal(scanMarketDiscovery(peers().slice(0, 7), "LIVE", now, peerSymbols).status, "INSUFFICIENT");
  assert.equal(scanMarketDiscovery(peers(), "LIVE", now, peerSymbols).status, "NO_MATCHES");
});

test("outages, stale, demo, invalid timestamps and no-liquidity rows fail closed", () => {
  const clean = peers();
  clean[0] = standard("BTC", { change24h: 12 });
  const scan = rows => scanMarketDiscovery(rows, "POLLING", now, peerSymbols);
  assert.equal(scan(clean).status, "OBSERVING");
  assert.equal(scanMarketDiscovery(clean,"DEGRADED",now,peerSymbols).observations.length,0);
  for (const bad of [
    { provenance: { ...clean[0].provenance, source: "DEMO" } },
    { provenance: { ...clean[0].provenance, observedAt: now - 60_000 } },
    { provenance: { ...clean[0].provenance, priceObservedAt: now - 60_000 } },
    { provenance: { ...clean[0].provenance, observedAt: now + 30_000 } },
    { provenance: { ...clean[0].provenance, observed: ["price"] } },
    { volume24h: 0 },
    { openInterest: 0 },
    { fundingRate: Number.NaN },
    { change24h: Infinity },
    { price: -1 },
  ]) {
    const scanResult = scan([ { ...clean[0], ...bad }, ...clean.slice(1)]);
    assert.equal(scanResult.observations.some(item => item.symbol === "BTC"), false);
  }
});

test("discovery ignores unsupported symbols and avoids circular winner-only peer comparison", () => {
  const rows = peers();
  rows[0] = standard("BTC", { change24h: 11 });
  const restricted = scanMarketDiscovery(rows, "LIVE", now, ["ETH","SOL","BNB"]);
  assert.equal(restricted.status, "INSUFFICIENT");
  assert.equal(restricted.observations.length, 0);
  const duplicated = scanMarketDiscovery([...rows, standard("BTC", { change24h: 25 })], "LIVE", now, peerSymbols);
  assert.equal(duplicated.verified, peerSymbols.length);
  assert.equal(duplicated.observations.filter(x => x.symbol === "BTC" && x.pattern === "PRICE_DISLOCATION").length,1);
});

test("empty, non-finite and odd/even median contracts are deterministic",()=>{
  assert.equal(medianFinite([]),null);
  assert.equal(medianFinite([1,4,2]),2);
  assert.equal(medianFinite([1,4]),2.5);
  assert.equal(medianFinite([Infinity,1]),null);
  assert.equal(robustDeviation(1,[1,1,1],0),null);
  assert.ok((robustDeviation(7,[0,0,0,0,0,0,0,7],.75)??0)>2.75);
});

test("one exchange connection feeds a 30-asset read-only scan; public admissions stay 10", () => {
  const read = path => readFileSync(new URL("../"+path, import.meta.url),"utf8");
  const page = read("src/routes/live.tsx");
  const view = read("src/components/public/live-discovery-panel.tsx");
  const alerts = read("src/hooks/use-market-discovery-alerts.ts");
  assert.match(page,/useDecisionRadar\(DISCOVERY_MARKET_SYMBOLS\)/);
  assert.match(page,/productionSnapshots = radar\.snapshots\.filter/);
  assert.match(page,/<LiveOpportunityBoard[\s\S]*?snapshots={productionSnapshots}/);
  assert.match(page,/<LiveDiscoveryPanel[\s\S]*?markets={radar\.markets\.markets}/);
  assert.match(page,/productionSnapshots\.map/);
  assert.match(view,/RESEARCH ONLY/);
  assert.match(view,/NO VERIFIED ENTRY/);
  assert.match(view,/scanMarketDiscovery/);
  assert.match(alerts,/Notification.requestPermission/);
  assert.match(alerts,/COOLDOWN_MS/);
  assert.doesNotMatch(view,/forecastProfit|guaranteedReturn|Math.random/);
});
