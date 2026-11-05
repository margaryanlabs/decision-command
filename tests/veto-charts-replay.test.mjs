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
  assert.equal(buildChartReplayWindow(bars(), -10, BASE + 160 * SPAN).candles.length, 0,
    "a negative historical cursor must not be silently clamped to the first candle");
  assert.equal(buildChartReplayWindow(bars(), 5000, BASE + 160 * SPAN).candles.length, 0,
    "a cursor beyond the observed snapshot must not be silently clamped to the latest candle");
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
test("replay cannot clamp to a closed prefix if the requested cursor is not one trailing unfinished candle", () => {
  const sample = bars(8);
  const receipt = sample[5].closeTime + 1;
  const twoUnclosed = buildChartReplayWindow(sample, 6, receipt);
  assert.equal(twoUnclosed.cursor, -1);
  assert.deepEqual(twoUnclosed.candles, [],
    "two unclosed bars are not an unambiguous single-tail fallback");

  const oneUnclosed = buildChartReplayWindow(sample.slice(0, 7), 6, receipt);
  assert.equal(oneUnclosed.cursor, 5);
  assert.equal(oneUnclosed.candles.at(-1).closeTime, sample[5].closeTime);

  const duplicate = buildChartReplayWindow([...sample.slice(0, 6), { ...sample[5] }],
    6, receipt);
  assert.equal(duplicate.cursor, -1);
  assert.deepEqual(duplicate.candles, [],
    "a duplicate closed row must not impersonate an unfinished trailing candle");
});


test("conflicting duplicates cannot be hidden by replay normalization", () => {
  const sample = bars(90);
  const fetchedAt = BASE + 90 * SPAN;
  const index = 71;
  const disputed = { ...sample[index], close: sample[index].close + 10 };
  const identical = { ...sample[index] };
  const original = buildChartReplayWindow(sample, 70, fetchedAt);
  assert.equal(original.candles.length, 71);
  for (const source of [
    [...sample, disputed],
    [disputed, ...sample],
    [...sample.slice(0, 72), disputed, ...sample.slice(72)],
  ]) {
    const result = buildChartReplayWindow(source, null, fetchedAt);
    assert.deepEqual(result.candles, [],
      "one conflicting duplicate must invalidate the entire replay history");
    assert.equal(result.total, 0);
    assert.equal(result.cursor, -1);
    assert.equal(buildChartReplayWindow(source, 70, fetchedAt).candles.length, 0,
      "replay must not hide a later contested candle via cursor slicing");
  }
  const deduped = buildChartReplayWindow([...sample, identical], 70, fetchedAt);
  assert.deepEqual(deduped, original,
    "a genuinely identical duplicate is only one observed bar");
  const futureDispute = {
    ...disputed,
    openTime: fetchedAt + SPAN,
    closeTime: fetchedAt + 2 * SPAN - 1,
  };
  assert.deepEqual(buildChartReplayWindow([...sample, futureDispute], 70, fetchedAt),
    original, "unclosed future bar cannot rewrite the historical prefix");
  assert.equal(buildChartReplayWindow(sample, 70, Number.NaN).candles.length, 0,
    "invalid fetch timestamp must not produce retrospective evidence");
});
