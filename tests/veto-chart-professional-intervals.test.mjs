import test from "node:test";
import assert from "node:assert/strict";
import { nativeCandleSpan, nativeChartIntervals } from "../src/domain/chart-native-intervals.ts";
import { aggregateClosedSeconds } from "../src/domain/chart-second-aggregation.ts";
import { fetchBinanceCandles } from "../src/data/market/binance-markets.ts";
import { fetchCandles } from "../src/data/market/market-intelligence.ts";

const t = 1_795_576_200_000;
const row = (openTime, i = 0) => ({
  openTime, closeTime: openTime + 999, open: 100 + i, high: 102 + i,
  low: 99 + i, close: 101 + i, volume: i === 2 ? 0 : 0.5,
  trades: i === 2 ? 0 : 2,
});
const raw = candle => [
  candle.openTime, String(candle.open), String(candle.high), String(candle.low),
  String(candle.close), String(candle.volume), candle.closeTime, "0", candle.trades,
];
const response = data => ({ ok: true, json: async () => data });

test("native capabilities distinguish venue and fixed/calendar interval boundaries", () => {
  assert.equal(nativeCandleSpan("binance-spot", "1s"), 1000);
  assert.equal(nativeCandleSpan("binance-usdm", "1s"), null);
  assert.equal(nativeCandleSpan("hyperliquid", "1s"), null);
  assert.equal(nativeCandleSpan("hyperliquid", "6h"), null);
  assert.equal(nativeCandleSpan("binance-usdm", "6h"), 21_600_000);
  assert.equal(nativeCandleSpan("hyperliquid", "8h"), 28_800_000);
  for (const invalid of ["1M","1w","3d","5s","constructor","__proto__"])
    assert.equal(nativeCandleSpan("binance-spot", invalid), null);
  assert.equal(nativeChartIntervals("binance-spot").length, 13);
  assert.equal(nativeChartIntervals("hyperliquid").length, 11);
});

test("aggregate genuine closed 1s candles, including observed zero-volume seconds", () => {
  const rows = Array.from({length: 10}, (_, i) => row(t + i * 1000, i));
  const result = aggregateClosedSeconds(rows, "5s", t + 10_000);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0], {
    openTime: t, closeTime: t + 4999, open: 100, high: 106, low: 99,
    close: 105, volume: 2, trades: 8,
  });
  assert.equal(result[1].close, 110);
  assert.equal(aggregateClosedSeconds(rows, "10s", t + 10_000).length, 1);
  assert.equal(aggregateClosedSeconds(rows, "10s", t + 9_999).length, 0);
});

test("missing, duplicated, malformed and open seconds cannot manufacture complete bars", () => {
  const rows = Array.from({length: 10}, (_, i) => row(t + i * 1000, i));
  assert.deepEqual(aggregateClosedSeconds(rows.filter((_, i) => i !== 1), "5s", t + 10_000)
    .map(c => c.openTime), [t + 5000]);
  assert.equal(aggregateClosedSeconds(rows.slice(1), "5s", t + 10_000).length, 1);
  assert.equal(aggregateClosedSeconds(rows, "5s", t + 5000).length, 1);
  assert.throws(() => aggregateClosedSeconds([rows[0], rows[0]], "5s", t + 10000), /INVALID_SECOND_AGGREGATION/);
  assert.throws(() => aggregateClosedSeconds([{...rows[0], volume: NaN}], "5s", t + 10000), /INVALID_SECOND_AGGREGATION/);
});

test("derived history requests only native Binance Spot 1s, paginates with exact nonoverlapping end times", async () => {
  const originalFetch = globalThis.fetch, originalNow = Date.now;
  const now = t + 120_123;
  const calls = [];
  try {
    Date.now = () => now;
    globalThis.fetch = async url => {
      const u = new URL(url);
      calls.push(u);
      const count = Number(u.searchParams.get("limit"));
      const end = Number(u.searchParams.get("endTime"));
      return response(Array.from({length: count}, (_, i) => raw(row(end + 1 - (count - i) * 1000))));
    };
    const result = await fetchCandles("BINANCE:SPOT:BTCUSDT", "30s", 40);
    assert.equal(result.length, 40);
    assert.equal(calls.length, 2);
    assert.ok(calls.every(u => u.hostname === "data-api.binance.vision" &&
      u.pathname === "/api/v3/klines" && u.searchParams.get("interval") === "1s" &&
      u.searchParams.get("symbol") === "BTCUSDT"));
    assert.equal(Number(calls[0].searchParams.get("endTime")) -
      Number(calls[1].searchParams.get("endTime")), 1_000_000);
    assert.equal(result.at(-1).closeTime, Math.floor(now / 30_000) * 30_000 - 1);
    const count = calls.length;
    await assert.rejects(fetchBinanceCandles("BINANCE:USDM:BTCUSDT", "5s", 40), /UNSUPPORTED/);
    await assert.rejects(fetchBinanceCandles("BINANCE:SPOT:BTCUSDT", "30s", 241), /UNSUPPORTED/);
    await assert.rejects(fetchCandles("BTC", "1s", 40), /UNSUPPORTED/);
    assert.equal(calls.length, count);
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
  }
});
