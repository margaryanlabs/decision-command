import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  binanceInstrumentId, fetchBinanceCatalog, fetchBinanceCandles,
  parseBinanceExchangeInfo, parseBinanceInstrumentId,
} from "../src/data/market/binance-markets.ts";
import {
  fetchChartMarkets, fetchCandles, fetchChartMidQuote, fetchOrderBook,
} from "../src/data/market/market-intelligence.ts";
import {
  resolveVerifiedSelectedMarket, searchMarkets,
} from "../src/domain/veto-market-catalog.ts";

const json = (body, status=200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" },
});
const spot = {
  symbols: [
    { symbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT", status: "TRADING",
      isSpotTradingAllowed: true },
    { symbol: "ETHBTC", baseAsset: "ETH", quoteAsset: "BTC", status: "TRADING",
      isSpotTradingAllowed: true },
    { symbol: "ADAUSDT", baseAsset: "ADA", quoteAsset: "USDT", status: "BREAK" },
    { symbol: "DOGEUSDT", baseAsset: "DOGE", quoteAsset: "USDT", status: "TRADING",
      isSpotTradingAllowed: false },
  ],
};
const usdm = {
  symbols: [
    { symbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT", status: "TRADING",
      contractType: "PERPETUAL", underlyingType: "COIN" },
    { symbol: "ETHUSDT_261225", baseAsset: "ETH", quoteAsset: "USDT",
      status: "TRADING", contractType: "CURRENT_QUARTER", underlyingType: "COIN" },
    { symbol: "XYZUSDT", baseAsset: "XYZ", quoteAsset: "USDT", status: "TRADING",
      contractType: "PERPETUAL", underlyingType: "STOCK" },
  ],
};
const mkKline = (s="BTCUSDT", interval="4h") => {
  void s; void interval;
  const span = 14_400_000;
  const t = Math.floor(Date.now()/span)*span - span;
  return [t, "75000.0", "75200.0", "74800.0", "75100.0",
    "120.5", t + span - 1, "9000000.0", 100, "40", "3000000", "0"];
};

test("canonical Binance SPOT and USD-M keys cannot collide or fall through Hyperliquid", () => {
  const spotKey = binanceInstrumentId("spot", "BTCUSDT");
  const perpKey = binanceInstrumentId("usdm", "BTCUSDT");
  assert.equal(spotKey, "BINANCE:SPOT:BTCUSDT");
  assert.equal(perpKey, "BINANCE:USDM:BTCUSDT");
  assert.notEqual(spotKey, perpKey);
  assert.deepEqual(parseBinanceInstrumentId(spotKey), { kind: "spot", symbol: "BTCUSDT" });
  assert.deepEqual(parseBinanceInstrumentId(perpKey), { kind: "usdm", symbol: "BTCUSDT" });
  for (const raw of ["BINANCE:SPOT:BTC/USDT", "binance:spot:BTCUSDT",
    "BINANCE:SPOT:../BTC", "BINANCE:INVERSE:BTCUSDT", "BTCUSDT"]) {
    assert.equal(parseBinanceInstrumentId(raw), null);
  }
  assert.equal(binanceInstrumentId("spot", "../../evil"), null);
});

test("exchangeInfo determines base and quote; only tradable spot and perpetual instruments appear", () => {
  const s = parseBinanceExchangeInfo(spot, "spot");
  const f = parseBinanceExchangeInfo(usdm, "usdm");
  assert.deepEqual(s.map(m => m.coin), ["BINANCE:SPOT:BTCUSDT", "BINANCE:SPOT:ETHBTC"]);
  assert.deepEqual(f.map(m => m.coin), ["BINANCE:USDM:BTCUSDT"]);
  assert.deepEqual(s[1] && [s[1].base, s[1].quote], ["ETH", "BTC"]);
  assert.equal(s[0].venue, "Binance");
  assert.equal(f[0].kind, "perp");
  assert.equal(parseBinanceExchangeInfo({symbols:"not-array"}, "spot").length, 0);
  assert.equal(parseBinanceExchangeInfo({symbols:[{...spot.symbols[0],symbol:"../evil"}]}, "spot").length, 0);
});

test("source-scoped selection fails closed independently for two Binance books", () => {
  const markets = [
    ...parseBinanceExchangeInfo(spot, "spot"),
    ...parseBinanceExchangeInfo(usdm, "usdm"),
  ];
  assert.equal(resolveVerifiedSelectedMarket("BINANCE:SPOT:BTCUSDT", markets, true, true), null);
  assert.equal(resolveVerifiedSelectedMarket("BINANCE:USDM:BTCUSDT", markets, true, true), null);
  assert.ok(resolveVerifiedSelectedMarket("BINANCE:SPOT:BTCUSDT", markets, false, false, true, false));
  assert.equal(resolveVerifiedSelectedMarket("BINANCE:USDM:BTCUSDT", markets, false, false, true, false), null);
  assert.ok(resolveVerifiedSelectedMarket("BINANCE:USDM:BTCUSDT", markets, false, false, false, true));
  assert.deepEqual(searchMarkets(markets, "ETHBTC").map(m => m.coin), ["BINANCE:SPOT:ETHBTC"]);
});

test("Binance spot/futures catalog routes separately and tolerates a partial outage", async () => {
  const orig = globalThis.fetch, urls=[];
  try {
    globalThis.fetch = async url => {
      urls.push(url);
      if (url.includes("/api/v3/exchangeInfo")) return json(spot);
      if (url.includes("/fapi/v1/exchangeInfo")) return json(usdm);
      throw Error("Unexpected URL " + url);
    };
    const c = await fetchBinanceCatalog();
    assert.equal(c.spotOk, true);
    assert.equal(c.usdmOk, true);
    assert.equal(c.markets.length, 3);
    assert.ok(urls.some(url => url.startsWith("https://data-api.binance.vision")));
    assert.ok(urls.some(url => url.startsWith("https://fapi.binance.com")));
    globalThis.fetch = async url =>
      url.includes("/api/v3/exchangeInfo") ? json(spot) : json({ error: "Unavailable" }, 503);
    const p = await fetchBinanceCatalog();
    assert.equal(p.spotOk, true);
    assert.equal(p.usdmOk, false);
    assert.equal(p.markets.length, 2);
  } finally { globalThis.fetch = orig; }
});

test("combined catalog includes Binance only on explicit opt-in; native + spot remain independent", async () => {
  const orig = globalThis.fetch, requests=[];
  try {
    globalThis.fetch = async (url, options) => {
      requests.push({url, options});
      if (String(url).includes("/api/v3/exchangeInfo")) return json(spot);
      if (String(url).includes("/fapi/v1/exchangeInfo")) return json(usdm);
      const body = JSON.parse(options.body);
      if (body.type === "perpDexs") return json([null]);
      if (body.type === "meta") return json({universe:[{name:"BTC"}]});
      if (body.type === "spotMeta") return json({
        tokens:[{index:0,name:"PURR"},{index:1,name:"USDC"}],
        universe:[{index:0,tokens:[0,1]}],
      });
      throw Error("Unexpected request");
    };
    const legacy = await fetchChartMarkets(undefined, { includeBinance: false });
    assert.equal(legacy.markets.some(m => m.venue === "Binance"), false);
    const withBinance = await fetchChartMarkets();
    assert.equal(withBinance.coverageComplete, true);
    assert.equal(withBinance.binanceSpotOk, true);
    assert.equal(withBinance.binanceUsdmOk, true);
    assert.ok(withBinance.markets.some(m => m.coin === "BTC"));
    assert.ok(withBinance.markets.some(m => m.coin === "PURR/USDC"));
    assert.ok(withBinance.markets.some(m => m.coin === "BINANCE:SPOT:ETHBTC"));
    assert.ok(withBinance.markets.some(m => m.coin === "BINANCE:USDM:BTCUSDT"));
  } finally { globalThis.fetch = orig; }
});

test("healthy markets are published before a slow USD-M reply or another HIP-3 builder", async () => {
  const orig = globalThis.fetch;
  let completeFutures, completeBuilder, resolveEarly;
  const futuresReply = new Promise(resolve => { completeFutures = resolve; });
  const builderReply = new Promise(resolve => { completeBuilder = resolve; });
  const early = new Promise(resolve => { resolveEarly = resolve; });
  try {
    globalThis.fetch = async (url, options) => {
      if (url.includes("/api/v3/exchangeInfo")) return json(spot);
      if (url.includes("/fapi/v1/exchangeInfo")) return futuresReply;
      const body = JSON.parse(options.body);
      if (body.type === "perpDexs") return json([null, {name:"xyz"}, {name:"late"}]);
      if (body.type === "meta" && body.dex === "late") return builderReply;
      if (body.type === "meta" && body.dex === "xyz") return json({universe:[{name:"NVDA"}]});
      if (body.type === "meta") return json({universe:[{name:"BTC"}]});
      if (body.type === "spotMeta") return json({
        tokens:[{index:0,name:"PURR"},{index:1,name:"USDC"}],
        universe:[{index:0,tokens:[0,1]}],
      });
      throw Error("Unexpected request");
    };

    const controller = new AbortController();
    const pending = fetchChartMarkets(controller.signal, { onProgress(catalog) {
      if (catalog.binanceSpotOk && catalog.perpOk && catalog.hip3Dexes === 1)
        resolveEarly(catalog);
    } });
    try {
      const partial = await Promise.race([
        early,
        pending.then(() => assert.fail("The catalog completed before either slow source replied")),
      ]);
      assert.equal(partial.sources.binanceUsdm, "loading");
      assert.equal(partial.sources.hip3, "loading");
      assert.ok(partial.markets.some(market => market.coin === "xyz:NVDA"));
      assert.ok(resolveVerifiedSelectedMarket("BINANCE:SPOT:BTCUSDT", partial.markets,
        partial.perpOk, partial.spotOk, partial.binanceSpotOk, partial.binanceUsdmOk));

      completeFutures(json({}, 451));
      completeBuilder(json({}, 503));
      const final = await pending;
      assert.equal(final.sources.binanceUsdm, "restricted");
      assert.equal(final.sources.hip3, "partial");
      assert.equal(final.coverageComplete, false);
      assert.ok(final.markets.some(market => market.coin === "BINANCE:SPOT:BTCUSDT"));
      assert.ok(!final.markets.some(market => market.coin === "BINANCE:USDM:BTCUSDT"));
    } finally {
      controller.abort();
      await pending.catch(() => {});
    }
  } finally { globalThis.fetch = orig; }
});

test("provider deadline retains healthy listings and classifies timeout and rate limit independently", async () => {
  const orig = globalThis.fetch, originalTimeout = AbortSignal.timeout;
  let expire;
  const providerDeadline = new AbortController();
  let expirationScheduled = false;
  try {
    AbortSignal.timeout = () => providerDeadline.signal;
    globalThis.fetch = async (url, options) => {
      if (url.includes("/api/v3/exchangeInfo")) return json(spot);
      if (url.includes("/fapi/v1/exchangeInfo")) return new Promise(resolve => { expire = resolve; });
      const body = JSON.parse(options.body);
      if (body.type === "meta") return json({}, 429);
      if (body.type === "spotMeta") return json({}, 503);
      return json([null]);
    };
    const catalog = await fetchChartMarkets(undefined, { onProgress(update) {
      if (update.binanceSpotOk && !expirationScheduled) {
        expirationScheduled = true;
        setImmediate(() => providerDeadline.abort(new DOMException("Timed out", "TimeoutError")));
      }
    } });
    assert.equal(catalog.sources.hlPerp, "rate-limited");
    assert.equal(catalog.sources.binanceUsdm, "timeout");
    assert.equal(catalog.sources.binanceSpot, "ready");
    assert.deepEqual(catalog.markets.map(market => market.coin), ["BINANCE:SPOT:BTCUSDT", "BINANCE:SPOT:ETHBTC"]);
    expire(json(usdm));
  } finally {
    AbortSignal.timeout = originalTimeout;
    globalThis.fetch = orig;
  }
});

test("cancelled catalog attempts publish nothing after abort and all failed sources reject", async () => {
  const orig = globalThis.fetch;
  const updates = [];
  const controller = new AbortController();
  let resolveLate;
  try {
    globalThis.fetch = async () => new Promise(resolve => { resolveLate = resolve; });
    const pending = fetchChartMarkets(controller.signal, { onProgress: catalog => updates.push(catalog) });
    await Promise.resolve();
    controller.abort();
    await assert.rejects(pending, /MARKET_CATALOG_ABORTED/);
    resolveLate(json(spot));
    await Promise.resolve();
    assert.deepEqual(updates, []);

    globalThis.fetch = async () => json({}, 503);
    await assert.rejects(fetchChartMarkets(), /MARKET_CATALOG_UNAVAILABLE/);
  } finally { globalThis.fetch = orig; }
});

test("Binance closed candle adapter validates timeframe, identity, ordering and volume", async () => {
  const orig = globalThis.fetch, calls=[];
  try {
    const row = mkKline();
    globalThis.fetch = async url => { calls.push(String(url)); return json([row]); };
    const s = await fetchCandles("BINANCE:SPOT:BTCUSDT", "4h", 40);
    const f = await fetchCandles("BINANCE:USDM:BTCUSDT", "4h", 40);
    assert.equal(s.length, 1);
    assert.deepEqual(s, f);
    assert.equal(s[0].close, 75100);
    assert.ok(calls[0].includes("/api/v3/klines?"));
    assert.ok(calls[1].includes("/fapi/v1/klines?"));
    assert.equal(new URL(calls[0]).searchParams.get("symbol"), "BTCUSDT");
    // 8h is now a supported native interval; verify it uses its own bar alignment.
    const span8=28_800_000;
    const open8=Math.floor(Date.now()/span8)*span8-span8;
    const row8=[open8,...row.slice(1,6),open8+span8-1,...row.slice(7)];
    globalThis.fetch=async url=>{calls.push(String(url));return json([row8]);};
    const eight=await fetchBinanceCandles("BINANCE:SPOT:BTCUSDT","8h",40);
    assert.equal(eight[0].openTime,open8);
    assert.equal(eight[0].closeTime,open8+span8-1);
    assert.equal(new URL(calls.at(-1)).searchParams.get("interval"),"8h");
    const beforeUnsupported=calls.length;
    await assert.rejects(() => fetchBinanceCandles("BINANCE:SPOT:BTCUSDT", "7h", 40),
      /UNSUPPORTED_BINANCE_CANDLE_REQUEST/);
    assert.equal(calls.length,beforeUnsupported);
    for (const bad of [
      [[...row.slice(0, 5), "", ...row.slice(6)]],
      [[...row.slice(0, 8), "abc", ...row.slice(9)]],
      [[row[0] + 1, ...row.slice(1)]],
      [[row[0], ...row.slice(1, 6), row[6] - 1, ...row.slice(7)]],
      [row, row],
      { error: "maintenance" },
    ]) {
      globalThis.fetch = async () => json(bad);
      await assert.rejects(() => fetchBinanceCandles("BINANCE:SPOT:BTCUSDT", "4h", 40),
        /INVALID_BINANCE_CANDLE/);
    }
    globalThis.fetch = async () => json([[...row.slice(0,5), "0", ...row.slice(6)]]);
    assert.equal((await fetchBinanceCandles("BINANCE:SPOT:BTCUSDT", "4h", 40))[0].volume, 0);
  } finally { globalThis.fetch = orig; }
});

test("Binance requests cannot be passed to Hyperliquid-only book and mid quote", async () => {
  await assert.rejects(() => fetchChartMidQuote("BINANCE:USDM:BTCUSDT"),
    /BINANCE_MID_NOT_CONNECTED/);
  await assert.rejects(() => fetchOrderBook("BINANCE:SPOT:ETHBTC"),
    /BINANCE_BOOK_NOT_CONNECTED/);
});

test("VETO Charts consumer gate, provenance and no-paper requirements remain wired", () => {
  const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const experience = read("src/components/charts/veto-charts-experience.tsx");
  const terminal = read("src/components/charts/veto-terminal-v18.tsx");
  const picker = read("src/components/charts/veto-market-picker.tsx");
  assert.match(experience, /const binanceDataApproved = true;/);
  assert.match(experience, /includeBinance: binanceDataApproved/);
  assert.match(experience, /!researchOnlySelected && <VetoChartsV137DecisionHud/);
  assert.match(experience, /!researchOnlySelected && <VetoChartsV125DecisionSurface/);
  assert.match(experience, /!researchOnlySelected && <VetoTerminalIntelligence/);
  assert.match(experience, /autoTradeOpen && !researchOnlySelected/);
  assert.match(terminal, /selectedMarket\.venue === "Hyperliquid"/);
  assert.match(terminal, /Binance.*klines/);
  assert.match(picker, /binanceSpotOk/);
});
