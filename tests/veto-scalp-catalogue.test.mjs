import assert from "node:assert/strict";
import test from "node:test";
import { parseHelixInstruments } from "../src/domain/veto-helix-market-universe.ts";
import { vetoVenueFeed } from "../src/domain/veto-multivenue-flow.ts";
import { fetchChartMarkets } from "../src/data/market/market-intelligence.ts";
import { resolveVerifiedSelectedMarket } from "../src/domain/veto-market-catalog.ts";
import {
  scalpCatalogueSymbols, scalpCexSymbols, scalpHyperliquidSymbols, scalpVenue,
} from "../src/domain/veto-scalp-catalogue.ts";

test("a venue catalogue admits exact symbols beyond BTC, ETH and SOL", () => {
  const spot = (symbol, baseAsset, quoteAsset) => ({ status: "TRADING", symbol, baseAsset, quoteAsset });
  const rows = parseHelixInstruments("binance", "spot", { symbols: [
    spot("XRPUSDT", "XRP", "USDT"),
    spot("DOGEUSDC", "DOGE", "USDC"),
    spot("SHIBUSD", "SHIB", "USDT"),
    spot("ARBUSDT", "ARB", "USDT"),
  ] });
  assert.deepEqual(scalpCexSymbols("binance-spot", rows), ["ARB", "XRP"]);
  const feed = vetoVenueFeed("binance-spot", "XRP");
  assert.equal(feed.exchangeSymbol, "XRPUSDT");
  assert.match(feed.wsUrl, /xrpusdt@depth@100ms\/xrpusdt@trade$/);
  assert.equal(vetoVenueFeed("kraken-spot", "XRP").exchangeSymbol, "XRP/USD");
});

test("dated or differently settled contracts cannot enter the perpetual universe", () => {
  const row = (contractType, marginAsset) => ({
    status: "TRADING", symbol: "XRPUSDT", baseAsset: "XRP", quoteAsset: "USDT", marginAsset, contractType,
  });
  for (const candidate of [row("CURRENT_QUARTER", "USDT"), row("PERPETUAL", "USDC")]) {
    const rows = parseHelixInstruments("binance", "usd_m", { symbols: [candidate] });
    assert.deepEqual(scalpCexSymbols("binance-usdm", rows), []);
  }
  const verified = parseHelixInstruments("binance", "usd_m", { symbols: [row("PERPETUAL", "USDT")] });
  assert.deepEqual(scalpCexSymbols("binance-usdm", verified), ["XRP"]);
});

test("Hyperliquid main perpetual catalogue rejects delisted, malformed and builder names", () => {
  assert.deepEqual(scalpHyperliquidSymbols({ universe: [
    { name: "HYPE" }, { name: "ETH", isDelisted: false }, { name: "OLD", isDelisted: true },
    { name: "xyz:ABC" }, { name: "HYPE" }, { name: "../XRP" }, {},
  ] }), ["ETH", "HYPE"]);
  assert.deepEqual(scalpCatalogueSymbols([null, "XRP", "XRP", "1INCH", "eth"]), ["1INCH", "XRP"]);
  assert.equal(scalpVenue("okx-swap"), "okx-swap");
  assert.equal(scalpVenue("unknown"), null);
  assert.equal(vetoVenueFeed("binance-spot", "../BTC"), null);
});

test("OKX linear USDT swaps use the canonical catalogue contract type", () => {
  const instrument = (instId, ctType, settleCcy) => ({
    instType: "SWAP", instId, ctType, settleCcy, state: "live", ctVal: "10",
  });
  const normalized = parseHelixInstruments("okx", "usd_m", { code: "0", data: [
    instrument("XRP-USDT-SWAP", "linear", "USDT"),
    instrument("DOGE-USD-SWAP", "inverse", "DOGE"),
    instrument("ETH-USDC-SWAP", "linear", "USDC"),
  ] });
  assert.deepEqual(scalpCexSymbols("okx-swap", normalized), ["XRP"]);
});

test("Charts uses fresh, scoped USDT listings when browser Binance Spot metadata fails", async t => {
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  let fallbackRequests = 0;
  let spotStatus = 503;
  let spotPayload;
  let observedAt = new Date().toISOString();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/api/charts-scalp-catalogue?venue=binance-spot") {
      fallbackRequests++;
      return Response.json({ ok: true, venue: "binance-spot", authorizesTrade: false,
        complete: true, observedAt, symbols: ["BTC", "ETH", "invalid?"] });
    }
    if (url === "https://data-api.binance.vision/api/v3/exchangeInfo")
      return spotPayload ? Response.json(spotPayload) : new Response(null, { status: spotStatus });
    if (url === "https://api.hyperliquid.xyz/info" && JSON.parse(options.body).type === "meta")
      return Response.json({ universe: [{ name: "BTC" }] });
    return Response.json([]);
  });
  try {
    const partial = await fetchChartMarkets();
    assert.equal(partial.sources.binanceSpot, "partial");
    assert.equal(partial.coverageComplete, false);
    const check = id => resolveVerifiedSelectedMarket(id, partial.markets,
      partial.perpOk, partial.spotOk, partial.binanceSpotOk, partial.binanceUsdmOk);
    assert.equal(check("BINANCE:SPOT:BTCUSDT").binanceSymbol, "BTCUSDT");
    assert.equal(check("BINANCE:SPOT:BTCUSDC"), null);
    assert.equal(check("BINANCE:USDM:BTCUSDT"), null);
    assert.equal(check("BINANCE:SPOT:SOLUSDT"), null);

    observedAt = new Date(Date.now() - 360_000).toISOString();
    assert.equal((await fetchChartMarkets()).binanceSpotOk, false);
    spotStatus = 451;
    assert.equal((await fetchChartMarkets()).sources.binanceSpot, "restricted");
    assert.equal(fallbackRequests, 2);

    spotPayload = { symbols: [{ status: "TRADING", symbol: "BTCUSDC", baseAsset: "BTC", quoteAsset: "USDC" }] };
    const direct = await fetchChartMarkets();
    assert.equal(direct.sources.binanceSpot, "ready");
    assert.ok(direct.markets.some(market => market.coin === "BINANCE:SPOT:BTCUSDC"));
    assert.equal(fallbackRequests, 2);
  } finally {
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else delete globalThis.window;
  }
});
