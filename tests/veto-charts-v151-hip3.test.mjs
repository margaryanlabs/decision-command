import assert from "node:assert/strict";
import test from "node:test";
import { chartVenueCapabilities } from "../src/domain/chart-venue-capabilities.ts";
import { readFileSync } from "node:fs";
import {
  combineMarkets, parsePerpDexNames, parsePerpMarkets, parseSpotMarkets,
  resolveVerifiedSelectedMarket, searchMarkets, normalizeMarketSearchQuery,
} from "../src/domain/veto-market-catalog.ts";
import {
  fetchCandles, fetchChartMarkets, fetchChartMidQuote,
} from "../src/data/market/market-intelligence.ts";

const response = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" },
});
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("HIP-3 DEX discovery accepts only exchange-list entries and caps fan-out", () => {
  assert.deepEqual(parsePerpDexNames([null, { name: "xyz" }, { name: "xyz" },
    { name: "io" }, { name: "../evil" }, { name: "" }, { name: 10 }]), ["xyz", "io"]);
  assert.deepEqual(parsePerpDexNames({ dexes: ["xyz"] }), []);
  const oversized = Array.from({ length: 100 }, (_, i) => ({ name: "dex" + i }));
  assert.equal(parsePerpDexNames(oversized).length, 24);
});

test("HIP-3 identity preserves DEX prefix; delisted and forged names are excluded", () => {
  const markets = parsePerpMarkets({ universe: [
    { name: "xyz:NVDA" }, { name: "SP500" }, { name: "GOLD" },
    { name: "xyz:DELIST", isDelisted: true },
    { name: "io:NVDA" }, { name: "bad:name:extra" },
    { name: "../escape" }, { name: "xyz:NVDA" },
  ] }, "xyz");
  assert.deepEqual(markets.map(m => m.coin), ["xyz:NVDA", "xyz:SP500", "xyz:GOLD"]);
  assert.deepEqual(markets.map(m => m.assetClass), ["equity", "index", "commodity"]);
  assert.ok(markets.every(m => m.kind === "perp" && m.dex === "xyz" && m.venue === "Hyperliquid"));
  assert.deepEqual(parsePerpMarkets({ universe: [{ name: "BTC" }] }).map(m => m.coin), ["BTC"]);
  assert.equal(parsePerpMarkets({ universe: [{ name: "NVDA" }] }, "../evil").length, 0);
});

test("unknown HIP-3 instruments are classified as HIP-3, not represented as shares", () => {
  const [market] = parsePerpMarkets({ universe: [{ name: "NEWUNKNOWN" }] }, "io");
  assert.equal(market.assetClass, "hip3");
  assert.equal(market.base, "NEWUNKNOWN");
  assert.equal(market.coin, "io:NEWUNKNOWN");
  const multi = combineMarkets(
    parsePerpMarkets({ universe: [{ name: "BTC" }] }),
    parsePerpMarkets({ universe: [{ name: "NVDA" }] }, "xyz"),
    parsePerpMarkets({ universe: [{ name: "NVDA" }] }, "io"),
  );
  assert.equal(multi.length, 3);
  // Equal ticker relevance uses the catalog's deterministic full-identity sort.
  assert.deepEqual(searchMarkets(multi, "NVDA").map(m => m.coin), ["io:NVDA", "xyz:NVDA"]);
  assert.deepEqual(searchMarkets(multi, "xyz:NVDA").map(m => m.coin), ["xyz:NVDA"]);
  assert.deepEqual(searchMarkets(multi, "io:NVDA").map(m => m.coin), ["io:NVDA"]);
  assert.equal(resolveVerifiedSelectedMarket("xyz:NVDA", multi, true, false)?.dex, "xyz");
  assert.equal(resolveVerifiedSelectedMarket("xyz:NVDA", multi, false, false), null);
});

test("Apple and familiar company searches only resolve exchange-listed contracts", () => {
  const available = combineMarkets(
    parsePerpMarkets({universe:[{name:"BTC"},{name:"ETH"}]}),
    parsePerpMarkets({universe:[{name:"xyz:AAPL"},{name:"xyz:NVDA"},{name:"xyz:GOLD"}]},"xyz"),
  );
  for(const query of ["Apple","Appl","APPLE INC","AAPL","эппл"]){
    assert.equal(normalizeMarketSearchQuery(query),"aapl");
    assert.deepEqual(searchMarkets(available,query).map(m=>m.coin),["xyz:AAPL"]);
  }
  assert.deepEqual(searchMarkets(available,"NVIDIA").map(m=>m.coin),["xyz:NVDA"]);
  assert.deepEqual(searchMarkets(available,"Gold").map(m=>m.coin),["xyz:GOLD"]);
  assert.deepEqual(searchMarkets(available,"золото").map(m=>m.coin),["xyz:GOLD"]);
  assert.deepEqual(searchMarkets(available,"TSLA"),[],"Unlisted contracts must not appear");
  assert.deepEqual(searchMarkets(available.filter(m=>m.coin!=="xyz:AAPL"),"Apple"),[],
    "An issuer alias must not create a nonexistent equity or quote");
  assert.equal(searchMarkets(available,"Apple","spot").length,0,
    "HIP-3 Apple perpetual cannot appear as a spot share");
});

test("catalog includes native/spot/HIP-3 when all provider metadata responds", async () => {
  const oldFetch = globalThis.fetch;
  const requests = [];
  try {
    globalThis.fetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      requests.push(body);
      if (body.type === "perpDexs")
        return response([null, { name: "xyz" }, { name: "io" }]);
      if (body.type === "spotMeta") return response({
        tokens: [{ index: 0, name: "USDC" }, { index: 1, name: "PURR" }],
        universe: [{ index: 0, tokens: [1, 0] }],
      });
      if (body.type === "meta" && !body.dex)
        return response({ universe: [{ name: "BTC" }, { name: "ETH" }] });
      if (body.type === "meta" && body.dex === "xyz")
        return response({ universe: [{ name: "xyz:NVDA" }, { name: "xyz:GOLD" }] });
      if (body.type === "meta" && body.dex === "io")
        return response({ universe: [{ name: "io:OTHER" }] });
      throw Error("Unexpected request " + JSON.stringify(body));
    };
    const catalog = await fetchChartMarkets(undefined, { includeBinance: false });
    assert.equal(catalog.perpOk, true);
    assert.equal(catalog.spotOk, true);
    assert.equal(catalog.coverageComplete, true);
    assert.equal(catalog.hip3Dexes, 2);
    assert.ok(catalog.markets.some(m => m.coin === "PURR/USDC" && m.kind === "spot"));
    assert.ok(catalog.markets.some(m => m.coin === "xyz:NVDA" && m.assetClass === "equity"));
    assert.ok(requests.some(r => r.type === "meta" && r.dex === "xyz"));
    assert.ok(requests.some(r => r.type === "meta" && r.dex === "io"));
  } finally { globalThis.fetch = oldFetch; }
});

test("partial HIP-3 outage shows partial coverage, never fabricates missing markets", async () => {
  const oldFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      if (body.type === "perpDexs")
        return response([null, { name: "xyz" }, { name: "io" }]);
      if (body.type === "meta" && body.dex === "io") return response({ error: "upstream" }, 503);
      if (body.type === "meta" && body.dex === "xyz")
        return response({ universe: [{ name: "xyz:SP500" }] });
      if (body.type === "meta") return response({ universe: [{ name: "BTC" }] });
      if (body.type === "spotMeta")
        return response({ universe: [{ index: 0, tokens: [1, 0] }],
          tokens: [{ index: 0, name: "USDC" }, { index: 1, name: "PURR" }] });
      throw Error("Unexpected request");
    };
    const partial = await fetchChartMarkets(undefined, { includeBinance: false });
    assert.equal(partial.coverageComplete, false);
    assert.equal(partial.hip3Dexes, 1);
    assert.ok(partial.markets.some(m => m.coin === "xyz:SP500"));
    assert.ok(!partial.markets.some(m => m.coin.startsWith("io:")));
  } finally { globalThis.fetch = oldFetch; }
});

test("builder mid and candle requests use the full market identity, not native data", async () => {
  const oldFetch = globalThis.fetch;
  const requests = [];
  const span = 14_400_000;
  const t = Math.floor(Date.now() / span) * span - span;
  try {
    globalThis.fetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      requests.push(body);
      if (body.type === "allMids") return response({ "xyz:NVDA": "175.25" });
      if (body.type === "candleSnapshot") return response([{
        s: "xyz:NVDA", i: "4h", t, T: t + span - 1,
        o: "174", h: "177", l: "173", c: "175", v: "123", n: 44,
      }]);
      throw Error("Unexpected request");
    };
    assert.equal(await fetchChartMidQuote("xyz:NVDA"), 175.25);
    assert.deepEqual(requests[0], { type: "allMids", dex: "xyz" });
    const candles = await fetchCandles("xyz:NVDA", "4h", 40);
    assert.equal(candles.length, 1);
    assert.equal(candles[0].close, 175);
    assert.equal(requests[1].req.coin, "xyz:NVDA");
    globalThis.fetch = async () => response({ NVDA: "175.25" });
    await assert.rejects(() => fetchChartMidQuote("xyz:NVDA"), /MID_NOT_LISTED/);
  } finally { globalThis.fetch = oldFetch; }
});

test("picker and paper actions remain contract-specific and fail closed for HIP-3", () => {
  const picker = read("src/components/charts/veto-market-picker.tsx");
  const workspace = read("src/components/charts/veto-charts-experience.tsx");
  assert.match(picker, /HIP-3.*PERP/);
  assert.match(picker, /not owned shares\/ETFs/);
  assert.match(picker, /assetFilter/);
  assert.match(workspace, /setCatalogStatus\(result.coverageComplete \? "ready" : "degraded"\)/);
  assert.match(workspace, /memberExperienceEnabled && marketCapabilities\.paperBot \? \{ onPaper/);
  // Even a verified HIP-3 contract with a complete source receipt stays research-only.
  const permissions = (symbol) =>
    chartVenueCapabilities({
      symbol,
      verifiedMarket: true,
      requestedSource: "Hyperliquid/candleSnapshot",
      result: { status: "READY", rows: Array.from({ length: 60 }), lastCloseTime: 120 },
      objects: [],
    });
  assert.equal(permissions("BTC").paperBot, true);
  assert.equal(permissions("xyz:NVDA").reason, "READY");
  assert.equal(permissions("xyz:NVDA").paperBot, false);
  assert.match(workspace, /!replaying&&!researchOnlySelected/);
  assert.match(workspace, /autoTradeOpen && !researchOnlySelected/);
});
