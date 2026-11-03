import assert from "node:assert/strict";
import test from "node:test";
import { buildChartReplayWindow } from "../src/domain/auto-chart-replay.ts";
import { analyzeAutoChart } from "../src/domain/auto-chart-analysis.ts";

const SPAN = 3_600_000;
const BASE = 1_780_000_000_000;

function bars(length = 160) {
  return Array.from({ length }, (_, i) => {
    const mid = 100 + i * .23 + Math.sin(i * .42) * 4;
    return {
      openTime: BASE + i * SPAN,
      closeTime: BASE + (i + 1) * SPAN - 1,
      open: mid - .5, high: mid + 1.4, low: mid - 1.5,
      close: mid + .4, volume: 250 + i, trades: 30,
    };
  });
}

test("replay stops at a closed candle and never reads later observations", () => {
  const sample = bars();
  const replay = buildChartReplayWindow(sample, 95, BASE + 160 * SPAN + 1000);
  assert.equal(replay.candles.length, 96);
  assert.equal(replay.candles.at(-1).openTime, sample[95].openTime);
  assert.equal(replay.asOf, sample[95].closeTime + 1);
  assert.equal(replay.cursor, 95);
  const result = analyzeAutoChart(replay.candles, "1h", replay.asOf);
  assert.equal(result.status, "READY");
  assert.equal(result.rows.at(-1).closeTime, sample[95].closeTime);
  assert.ok(result.confirmedHighs.every((pivot) => pivot.index <= 92));
});

test("future mutation cannot change a historical replay", () => {
  const sample = bars();
  const first = buildChartReplayWindow(sample, 100, BASE + 160 * SPAN + 1000);
  const original = analyzeAutoChart(first.candles, "1h", first.asOf);
  const altered = sample.map((bar, i) => i > 100 ? { ...bar, close: bar.close * 1.2, high: bar.high * 1.3 } : bar);
  const changed = buildChartReplayWindow(altered, 100, BASE + 160 * SPAN + 1000);
  const next = analyzeAutoChart(changed.candles, "1h", changed.asOf);
  assert.deepEqual(next.supports, original.supports);
  assert.deepEqual(next.resistances, original.resistances);
  assert.deepEqual(next.fibonacci, original.fibonacci);
  assert.equal(next.direction, original.direction);
});

test("replay handles missing or malformed cursor without inventing candles", () => {
  assert.equal(buildChartReplayWindow(bars(), -10, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow(bars(), 5000, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow(bars(), -10, BASE + 160 * SPAN).candles.length, 1);
  assert.equal(buildChartReplayWindow(bars(), 5000, BASE + 160 * SPAN).candles.length, 160);
  assert.equal(buildChartReplayWindow(bars(), Number.NaN, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow([], 30, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow(bars(), null, BASE).asOf, BASE);
});

test("unfinished newest exchange candle is excluded from historical replay", () => {
  const sample = bars();
  const lastClosedAt = sample[158].closeTime + 1;
  const result = buildChartReplayWindow(sample, 159, lastClosedAt);
  assert.equal(result.total, 159);
  assert.equal(result.candles.length, 159);
  assert.equal(result.candles.at(-1).closeTime, sample[158].closeTime);
  assert.equal(result.asOf, sample[158].closeTime + 1);
});

