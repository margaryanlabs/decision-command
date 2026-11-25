import assert from "node:assert/strict";
import test from "node:test";
import { buildEngineComparison } from "../review/charts/engine-comparison-model.ts";

const hour = 3_600_000;
const asOf = Date.UTC(2026, 10, 25, 7);
const rows = Array.from({ length: 241 }, (_, index) => {
  const openTime = asOf - (240 - index) * hour;
  const close = 60_000 + 900 * Math.sin(index / 8);
  const open = 60_000 + 900 * Math.sin((index - 1) / 8);
  return {
    openTime, closeTime: openTime + hour - 1,
    open, high: Math.max(open, close) + 50 + (index % 17),
    low: Math.min(open, close) - 50 - (index % 13),
    close, volume: index + 1, trades: 10,
  };
});

test("comparison keeps verified OHLCV, source and object identities", () => {
  const comparison = buildEngineComparison(rows, asOf);
  assert.equal(comparison.result.status, "READY");
  assert.deepEqual(comparison.result.rows, rows.slice(0, 240));
  assert.ok(comparison.objects.length > 0 && comparison.objects.length <= 12);
  const closeTimes = new Set(comparison.result.rows.map(row => row.closeTime));
  const openTimes = new Set(comparison.result.rows.map(row => row.openTime));
  assert.equal(new Set(comparison.objects.map(object => object.id)).size, comparison.objects.length);
  for (const object of comparison.objects) {
    assert.equal(object.source, "Hyperliquid/candleSnapshot");
    assert.ok(object.confirmedAt < asOf);
    assert.ok(object.candleRefs.every(time => closeTimes.has(time)));
    if (object.line) {
      assert.ok(openTimes.has(object.line.from));
      assert.ok(openTimes.has(object.line.to));
      assert.ok(object.line.from < object.line.to);
    }
  }
  assert.deepEqual(buildEngineComparison(rows.slice(0, 240), asOf), comparison);
});

test("comparison does not draw evidence across an insufficient contiguous suffix", () => {
  const withGap = rows.filter((_, index) => index !== 220);
  const comparison = buildEngineComparison(withGap, asOf);
  assert.equal(comparison.result.status, "INSUFFICIENT");
  assert.deepEqual(comparison.objects, []);
  assert.equal(comparison.result.rows.length, 19);
});
