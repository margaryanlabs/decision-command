import assert from "node:assert/strict";
import test from "node:test";
import { analyzeAutoChart, closedAutoChartCandles } from "../src/domain/auto-chart-analysis.ts";

// Deterministic exchange-like candles, never generated inside production logic.
const SPAN = 3_600_000;
const BASE = 1_780_000_000_000;
function series(n = 150) {
  return Array.from({ length: n }, (_, i) => {
    const base = 100 + i * .17 + Math.sin(i * .6) * 2.5;
    return {
      openTime: BASE + i * SPAN,
      closeTime: BASE + (i + 1) * SPAN - 1,
      open: base - .4, high: base + 1.25, low: base - 1.4,
      close: base + .3, volume: 200 + i, trades: 40,
    };
  });
}
const now = BASE + 150 * SPAN + 1500;


test("inclusive exchange candle end must not be counted as closed until T plus 1ms", () => {
  const source = series(60);
  const closeT = source.at(-1).closeTime;
  const exactlyAtT = closedAutoChartCandles(source, "1h", closeT);
  assert.equal(exactlyAtT.length, 59,
    "T is the inclusive final millisecond, not proof the candle is closed");
  assert.ok(exactlyAtT.every((bar) => bar.closeTime < closeT),
    "no analyzer candle may have an as-of time later than its source receipt");
  assert.equal(analyzeAutoChart(source, "1h", closeT).status, "INSUFFICIENT",
    "premature 60th bar must not manufacture a READY analysis");

  const immediatelyAfter = closedAutoChartCandles(source, "1h", closeT + 1);
  assert.equal(immediatelyAfter.length, 60);
  const ready = analyzeAutoChart(source, "1h", closeT + 1);
  assert.equal(ready.status, "READY",
    "closed 60th candle becomes available one millisecond after inclusive end");
  assert.equal(ready.lastCloseTime, closeT);
});

test("rejects an incomplete current bar, malformed prices and future candles", () => {
  const rows = series();
  const future = { ...rows.at(-1), openTime: now + SPAN, closeTime: now + 2 * SPAN };
  const malformed = { ...rows[0], openTime: BASE - SPAN, closeTime: BASE - 1, low: 1000 };
  const accepted = closedAutoChartCandles([...rows, future, malformed], "1h", now);
  assert.equal(accepted.length, 150);
  assert.equal(accepted.at(-1).close, rows.at(-1).close);
});

test("normalizes out-of-order duplicate bars and preserves only the latest contiguous segment", () => {
  const rows = series();
  const gap = [...rows.slice(0, 100), ...rows.slice(112)];
  const accepted = closedAutoChartCandles(gap.toReversed(), "1h", now);
  assert.equal(accepted.length, 38);
  assert.equal(analyzeAutoChart(gap, "1h", now).status, "INSUFFICIENT");
});

test("closed-candle engine supplies observed only math and bounded support/resistance", () => {
  const result = analyzeAutoChart(series(), "1h", now);
  assert.equal(result.status, "READY");
  assert.equal(result.rows.length, 150);
  assert.ok(result.atr14 > 0);
  assert.ok(result.rsi14 >= 0 && result.rsi14 <= 100);
  assert.equal(result.ema20.filter((v) => v !== null).length, 131);
  assert.equal(result.ema50.filter((v) => v !== null).length, 101);
  assert.equal(result.fibonacci.length, 5);
  assert.ok(result.supports.every((v) => v.price < result.latestPrice));
  assert.ok(result.resistances.every((v) => v.price > result.latestPrice));
  assert.ok(result.confirmedHighs.every((p) => p.index <= 146));
});

test("stale data never becomes an authorized current scenario", () => {
  const result = analyzeAutoChart(series(), "1h", now + 5 * SPAN);
  assert.equal(result.status, "STALE");
});
