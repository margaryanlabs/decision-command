import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  FALLBACK_MARKETS, combineMarkets, isChartMarketCoin,
  parsePerpMarkets, parseSpotMarkets, resolveVerifiedSelectedMarket, searchMarkets, selectMarketPickerResults,
} from "../src/domain/veto-market-catalog.ts";

test("exchange-listed perp universe replaces the artificial three-coin selector", () => {
  const result = parsePerpMarkets({ universe: [
    { name: "BTC" }, { name: "ETH" }, { name: "SOL" },
    { name: "DOGE" }, { name: "AVAX" }, { name: "HYPE" },
    { name: "DOGE" }, { name: "DELISTED", isDelisted: true },
  ] });
  assert.equal(result.length, 6);
  assert.equal(result.find(x => x.coin === "HYPE")?.kind, "perp");
  assert.equal(result.find(x => x.coin === "BTC")?.label, "Bitcoin");
  assert.deepEqual(result.map(x => x.coin), ["BTC","ETH","SOL","DOGE","AVAX","HYPE"]);
});

test("invalid, malformed or injected exchange symbols cannot enter saved chart state", () => {
  for (const bad of [
    null, 123, "", "BTC/USDT", "<script>", "../evil", "BTC::X",
    "BAD VALUE", "x".repeat(80), "@bad", "@123456789", "COIN#1",
  ]) {
    assert.equal(isChartMarketCoin(bad), false, String(bad));
  }
  for (const good of ["BTC", "PEPE", "xyz:AAA", "@0", "@107", "PURR/USDC"]) {
    assert.equal(isChartMarketCoin(good), true, good);
  }
  assert.deepEqual(parsePerpMarkets({ universe: [
    { name: "BTC" }, { name: "<img>" }, { name: "BTC/USDT" },
  ] }).map(x => x.coin), ["BTC"]);
});

test("HyperCore spot indices map to real API candleSnapshot identifiers", () => {
  const payload = {
    tokens: [
      { index: 0, name: "USDC" }, { index: 1, name: "PURR" },
      { index: 150, name: "HYPE" }, { index: 90, name: "HFUN" },
    ],
    universe: [
      { index: 0, name: "PURR/USDC", tokens: [1, 0] },
      { index: 107, name: "@107", tokens: [150, 0] },
      { index: 108, name: "@108", tokens: [90, 0] },
    ],
  };
  const result = parseSpotMarkets(payload);
  assert.deepEqual(result.map(x => x.coin), ["PURR/USDC", "@107", "@108"]);
  assert.deepEqual(result.map(x => x.base), ["PURR", "HYPE", "HFUN"]);
  assert.ok(result.every(x => x.kind === "spot" && x.quote === "USDC"));
});

test("spot parser rejects unknown token pairs, invalid indices and duplicates", () => {
  const pairs = parseSpotMarkets({
    tokens: [{ index: 0, name: "USDC" }, { index: 15, name: "ABC" }],
    universe: [
      { index: 12, tokens: [15, 0] },
      { index: 12, tokens: [15, 0] },
      { index: 13, tokens: [999, 0] },
      { index: -1, tokens: [15, 0] },
      { index: 14, tokens: [15, 0], isDelisted: true },
    ],
  });
  assert.deepEqual(pairs.map(x => x.coin), ["@12"]);
  assert.deepEqual(parseSpotMarkets([]), []);
  assert.deepEqual(parseSpotMarkets({ universe: [] }), []);
});

test("search supports spot/perp distinctions and exact ticker first", () => {
  const markets = combineMarkets(
    parsePerpMarkets({ universe: [{ name: "BTC" }, { name: "ETH" }, { name: "HYPE" }] }),
    parseSpotMarkets({ tokens: [
      { index: 0, name: "USDC" }, { index: 150, name: "HYPE" },
    ], universe: [{ index: 107, tokens: [150,0] }] }),
  );
  assert.deepEqual(searchMarkets(markets, "hype").map(x => x.coin), ["HYPE", "@107"]);
  assert.deepEqual(searchMarkets(markets, "hype", "spot").map(x => x.coin), ["@107"]);
  assert.deepEqual(searchMarkets(markets, "eth", "perp").map(x => x.coin), ["ETH"]);
  assert.equal(searchMarkets(markets, "nonexistent").length, 0);
  assert.equal(searchMarkets(markets, "", "all", 2).length, 2);
});

test("partial source coverage is explicit: fallback is never presented as the global universe", () => {
  assert.deepEqual(FALLBACK_MARKETS.map(m => m.coin), ["BTC", "ETH", "SOL"]);
  const api = readFileSync(new URL("../src/data/market/market-intelligence.ts", import.meta.url), "utf8");
  const experience = readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  const picker = readFileSync(new URL("../src/components/charts/veto-market-picker.tsx", import.meta.url), "utf8");
  const terminal = readFileSync(new URL("../src/components/charts/veto-terminal-v18.tsx", import.meta.url), "utf8");
  assert.match(api, /type: "meta"/);
  assert.match(api, /type: "spotMeta"/);
  assert.match(experience, /fetchChartMarkets\(controller[.]signal,\s*\{/);
  assert.match(experience, /isChartMarketCoin\(item[.]symbol\)/);
  assert.match(picker, /data-v43-market-picker/);
  assert.match(picker, /aria-label=\{ru \? "Поиск по всем доступным рынкам"/);
  assert.match(terminal, /<VetoMarketPicker/);
  assert.doesNotMatch(terminal, /const assets = \["BTC", "ETH", "SOL"\]/);
});

test("picker ranks all exchange rows before limiting the first 100 results", () => {
  const markets = Array.from({ length: 170 }, (_, i) => {
    const coin = "T" + String(i).padStart(3, "0");
    return { coin, base: coin, quote: "USD", kind: "perp", venue: "Hyperliquid", label: coin };
  });
  const ranked = selectMarketPickerResults(markets, "", "all", ["T169"], ["T168"], 100);
  assert.equal(ranked.total, 170);
  assert.equal(ranked.results.length, 100);
  assert.deepEqual(ranked.results.slice(0, 3).map(m => m.coin), ["T169", "T168", "T000"]);
  assert.deepEqual(markets.slice(0, 3).map(m => m.coin), ["T000", "T001", "T002"],
    "Sorting must not mutate provider data");
  const searched = selectMarketPickerResults(markets, "t169", "perp", ["T001"], ["T168"], 100);
  assert.deepEqual(searched.results.map(m => m.coin), ["T169"],
    "Search relevance takes precedence over unrelated favorites");
  assert.equal(searched.total, 1);
  const filtered = selectMarketPickerResults(markets, "", "spot", ["T169"], [], 100);
  assert.deepEqual(filtered, { results: [], total: 0 });
});

test("market picker shows a truthful visible/total count for clipped catalogs", () => {
  const picker = readFileSync(new URL("../src/components/charts/veto-market-picker.tsx", import.meta.url), "utf8");
  assert.match(picker, /selectMarketPickerResults\(source, query, kind, favorites, recent, controlledOpen===undefined\?100:source\.length\)/);
  assert.match(picker, /const pageSize=100/);
  assert.match(picker, /matched\.slice\(pageIndex\*pageSize,\(pageIndex\+1\)\*pageSize\)/);
  assert.match(picker, /data-catalog-verified-total=\{catalogCounts\.total\} data-catalog-matches=\{total\}/);
  assert.match(picker, /results\.length\}\s*\/\s*\{total/);
  assert.match(picker, /total > results\.length/);
  assert.match(picker, /Уточните поиск/);
});

test("restored market identity is never invented when catalog coverage is unavailable", () => {
  const perps = parsePerpMarkets({ universe: [{ name: "BTC" }, { name: "ETH" }] });
  const spots = parseSpotMarkets({
    tokens: [{ index: 0, name: "USDC" }, { index: 150, name: "HYPE" }],
    universe: [{ index: 107, tokens: [150, 0] }],
  });
  const both = combineMarkets(perps, spots);
  assert.equal(resolveVerifiedSelectedMarket("@107", both, true, true)?.label, "HYPE / USDC");
  assert.equal(resolveVerifiedSelectedMarket("BTC", both, true, true)?.kind, "perp");
  assert.equal(resolveVerifiedSelectedMarket("@107", both, true, false), null,
    "Failed spotMeta must not assert that @107 is a USD perpetual");
  assert.equal(resolveVerifiedSelectedMarket("BTC", both, false, true), null,
    "Failed perp metadata must not certify a fallback BTC label");
  assert.equal(resolveVerifiedSelectedMarket("@107", perps, true, false), null,
    "A stale restored market is unverified, not reinterpreted as a perp");
  assert.equal(resolveVerifiedSelectedMarket("NONLISTED", both, true, true), null);
  assert.equal(resolveVerifiedSelectedMarket("<script>", both, true, true), null);
  const picker = readFileSync(new URL("../src/components/charts/veto-market-picker.tsx", import.meta.url), "utf8");
  assert.match(picker, /resolveVerifiedSelectedMarket\(\s*marketCoin, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,/);
  assert.match(picker, /data-market-verified=/);
  assert.match(picker, /MARKET UNVERIFIED/);
  assert.doesNotMatch(picker, /const quote = current\?\.quote \?\? "USD"/);
  assert.doesNotMatch(picker, /const marketKind = current\?\.kind \?\? "perp"/);
});


test("Known display names aid full catalog search without creating instruments",async()=>{
 const {marketDisplayName}=await import("../src/domain/veto-market-catalog.ts");
 const markets=parsePerpMarkets({universe:[{name:"LINK"},{name:"UNLISTEDTOKEN"}]});
 assert.equal(marketDisplayName(markets[0]),"Chainlink");
 assert.deepEqual(searchMarkets(markets,"chainlink").map(m=>m.coin),["LINK"]);
 assert.equal(marketDisplayName(markets[1]),"UNLISTEDTOKEN");
 assert.equal(searchMarkets(markets,"Apple").length,0);
 const equities=parsePerpMarkets({universe:[{name:"AAPL"}]},"xyz");
 assert.equal(marketDisplayName(equities[0]),"Apple");
 assert.equal(equities[0].kind,"perp");
 assert.equal(equities[0].coin,"xyz:AAPL");
});
