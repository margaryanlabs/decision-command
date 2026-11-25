import test from "node:test";
import assert from "node:assert/strict";
import { searchMarkets, marketDisplayName, selectMarketPickerResults, resolveVerifiedSelectedMarket } from "../src/domain/veto-market-catalog.ts";

const markets = [
  { coin: "BTC", base: "BTC", quote: "USD", kind: "perp", venue: "Hyperliquid", label: "Bitcoin" },
  { coin: "BINANCE:SPOT:BTCUSDT", base: "BTC", quote: "USDT", kind: "spot", venue: "Binance", binanceMarket: "spot", binanceSymbol: "BTCUSDT", label: "BTC / USDT" },
  { coin: "BINANCE:USDM:BTCUSDT", base: "BTC", quote: "USDT", kind: "perp", venue: "Binance", binanceMarket: "usdm", binanceSymbol: "BTCUSDT", label: "BTC / USDT" },
  { coin: "BINANCE:SPOT:ETHBTC", base: "ETH", quote: "BTC", kind: "spot", venue: "Binance", binanceMarket: "spot", binanceSymbol: "ETHBTC", label: "ETH / BTC" },
  { coin: "xyz:AAPL", base: "AAPL", quote: "USD", kind: "perp", venue: "Hyperliquid", dex: "xyz", assetClass: "equity", label: "AAPL · HIP-3 xyz" },
  { coin: "COIN", base: "COIN", quote: "USD", kind: "perp", venue: "Hyperliquid", label: "COIN" },
];
const ids = (query, kind = "all") => searchMarkets(markets, query, kind).map(m => m.coin);

test("pair syntax preserves both actual Binance listings without substituting USD", () => {
  for (const query of ["BTC/USDT", "BTC USDT", "BTC-USDT", "BTCUSDT"]) {
    assert.deepEqual(ids(query), ["BINANCE:SPOT:BTCUSDT", "BINANCE:USDM:BTCUSDT"], query);
  }
  assert.deepEqual(ids("ETHBTC"), ["BINANCE:SPOT:ETHBTC"]);
});
test("names, aliases and venue/type qualifiers search one catalog entry", () => {
  assert.deepEqual(ids("Bitcoin Binance"), ["BINANCE:SPOT:BTCUSDT", "BINANCE:USDM:BTCUSDT"]);
  assert.deepEqual(ids("биткоин бинанс спот"), ["BINANCE:SPOT:BTCUSDT"]);
  assert.deepEqual(ids("BTC Binance perpetual"), ["BINANCE:USDM:BTCUSDT"]);
  assert.deepEqual(ids("Apple Hyperliquid"), ["xyz:AAPL"]);
  assert.deepEqual(ids("Apple Binance"), []);
  assert.deepEqual(ids("TSLA"), []);
  assert.deepEqual(ids("BTC/USDT", "spot"), ["BINANCE:SPOT:BTCUSDT"]);
});
test("readable names never create markets or mislabel unrelated crypto tickers", () => {
  assert.equal(marketDisplayName(markets[1]), "Bitcoin");
  assert.equal(marketDisplayName(markets[4]), "Apple Inc.");
  assert.equal(marketDisplayName(markets[5]), "COIN");
  assert.equal(resolveVerifiedSelectedMarket(markets[1].coin, markets, true, true, false, true), null);
});
test("favorites remain venue-specific and exact query relevance wins", () => {
  assert.equal(selectMarketPickerResults(markets, "", "all", [markets[2].coin], [], 1).results[0].coin, markets[2].coin);
  assert.equal(selectMarketPickerResults(markets, "ETHBTC", "all", [markets[2].coin], [], 1).results[0].coin, markets[3].coin);
});
