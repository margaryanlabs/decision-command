import assert from "node:assert/strict";
import test from "node:test";
import {CHART_DEPTH_SPACING_MS} from "../src/domain/chart-order-flow.ts";
import {createMarketDataGatewayBuffer} from "../src/domain/veto-market-gateway-core.ts";

const now = 1_800_000_000_000;
const binance = {
  venue: "binance-spot", base: "BTC", symbol: "binance-spot:BTC",
  exchangeSymbol: "BTCUSDT", quote: "USDT", quality: "BINANCE_SEQUENCED_20",
};
const bybit = {
  venue: "bybit-linear", base: "BTC", symbol: "bybit-linear:BTC",
  exchangeSymbol: "BTCUSDT", quote: "USDT",
  quality: "BYBIT_INCREMENTAL_UNCHECKSUMMED",
};
const book = (feed, time = now) => ({
  symbol: feed.symbol, observedAt: time,
  bids: [{price: 99, size: 2, quoteNotional: 198}],
  asks: [{price: 101, size: 3, quoteNotional: 303}],
});
const trade = (feed, id = "one", time = now) => ({
  symbol: feed.symbol, id: feed.symbol + ":" + id,
  side: "B", price: 100, size: 2, quoteNotional: 200, time,
});

test("does not publish synthetic liquidity or live status before evidence", () => {
  const core = createMarketDataGatewayBuffer(binance);
  const first = core.snapshot(now);
  assert.equal(first.status, "CONNECTING");
  assert.equal(first.book, null);
  assert.deepEqual(first.trades, []);
  assert.equal(first.authorizesTrade, false);
  assert.equal(first.sourceKey, "binance-spot:BTC:USDT");
  core.connect(now);
  assert.equal(core.snapshot(now).status, "CONNECTING");
  assert.equal(core.snapshot(now + 16_000).status, "DEGRADED");
});

test("preserves source identity, distinct book and tape, CVD and revisions", () => {
  const core = createMarketDataGatewayBuffer(binance);
  core.connect(now);
  assert.equal(core.ingest({kind: "book", book: book(binance),
    quality: "BINANCE_SEQUENCED_20"}, now), true);
  assert.equal(core.ingest({kind: "trades", trades: [trade(binance)]}, now), true);
  assert.equal(core.ingest({kind: "trades", trades: [trade(binance)]}, now), true);
  const data = core.snapshot(now);
  assert.equal(data.status, "LIVE");
  assert.equal(data.book.bids[0].quoteNotional, 198);
  assert.equal(data.trades.length, 1);
  assert.equal(data.session.buyQuote, 200);
  assert.equal(data.session.sellQuote, 0);
  assert.equal(data.session.tradeCount, 1);
  assert.equal(data.depthFrames.length, 1);
  assert.equal(data.flowPrints.length, 1);
  assert.equal(data.revision, 3);
  assert.equal(data.exchangeClockOffsetMs, 0);
});

test("rejects mixed venue data and wipes session evidence on disconnect", () => {
  const core = createMarketDataGatewayBuffer(binance);
  core.connect(now);
  assert.equal(core.ingest({kind: "book", book: book(bybit),
    quality: "BYBIT_INCREMENTAL_UNCHECKSUMMED"}, now), false);
  const data = core.snapshot(now);
  assert.equal(data.issue, "INVALID_BOOK");
  assert.equal(data.book, null);
  assert.equal(data.connected, false);
  core.connect(now + 1_000);
  assert.equal(core.snapshot(now + 1_000).epoch, 2);
  assert.equal(core.snapshot(now + 1_000).session.tradeCount, 0);
});

test("fails closed on sequencing gap and never shows old data after reconnect", () => {
  const core = createMarketDataGatewayBuffer(bybit);
  core.connect(now);
  core.ingest({kind: "book", book: book(bybit),
    quality: "BYBIT_INCREMENTAL_UNCHECKSUMMED"}, now);
  core.ingest({kind: "trades", trades: [trade(bybit)]}, now);
  assert.equal(core.ingest({kind: "gap", reason: "SEQUENCE_GAP"}, now + 1), false);
  assert.equal(core.snapshot(now + 1).status, "DEGRADED");
  assert.equal(core.snapshot(now + 1).depthFrames.length, 0);
  assert.equal(core.snapshot(now + 1).session.buyQuote, 0);
  core.connect(now + 2);
  assert.equal(core.snapshot(now + 2).book, null);
});

test("expired depth and tape are omitted, never retimestamped as live", () => {
  const core = createMarketDataGatewayBuffer(binance);
  core.connect(now);
  core.ingest({kind: "book", book: book(binance),
    quality: "BINANCE_SEQUENCED_20"}, now);
  core.ingest({kind: "trades", trades: [trade(binance)]}, now);
  const stale = core.snapshot(now + 16_000);
  assert.equal(stale.status, "DEGRADED");
  assert.equal(stale.bookCurrent, false);
  assert.equal(stale.tradesCurrent, false);
  assert.equal(stale.book, null);
  assert.deepEqual(stale.trades, []);
});

test("revision listeners are bounded and unsubscribed", () => {
  const core = createMarketDataGatewayBuffer(binance);
  const seen = [];
  const off = core.subscribe(revision => seen.push(revision));
  core.connect(now); off(); core.disconnect("TEST_DISCONNECT", now);
  assert.deepEqual(seen, [1]);
});


test("gateway replay samples depth over elapsed intervals", () => {
  const start = now - now % CHART_DEPTH_SPACING_MS;
  const core = createMarketDataGatewayBuffer(binance);
  core.connect(start);
  const next = start + CHART_DEPTH_SPACING_MS;
  for (const time of [start, start + 500, next]) {
    assert.equal(core.ingest({kind: "book", quality: binance.quality, book:book(binance,time)},time),true);
  }
  assert.deepEqual(core.snapshot(next).depthFrames.map(frame=>frame.observedAt),[start,next]);
});
