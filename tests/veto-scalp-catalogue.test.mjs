import assert from "node:assert/strict";
import test from "node:test";
import { parseHelixInstruments } from "../src/domain/veto-helix-market-universe.ts";
import { vetoVenueFeed } from "../src/domain/veto-multivenue-flow.ts";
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
