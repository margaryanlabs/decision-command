import assert from "node:assert/strict";
import test from "node:test";
import {
  FIXED_CANDIDATES,
  evaluateArena,
  parseCandleCsv,
  syntheticCandles,
} from "../src/lib/alpha-factory.ts";

const csvFrom = (rows) => [
  "timestamp,open,high,low,close,volume",
  ...rows.map((r) => [new Date(r.time).toISOString(),r.open,r.high,r.low,r.close,1].join(",")),
].join("\n");

test("sample generation is explicitly synthetic, reproducible and time-ordered", () => {
  const a = syntheticCandles();
  assert.equal(a.length, 840);
  assert.deepEqual(a, syntheticCandles());
  assert.ok(a.every((b, i) => b.low <= Math.min(b.open, b.close) &&
    b.high >= Math.max(b.open, b.close) && (i === 0 || b.time > a[i - 1].time)));
});

test("CSV parsing validates required columns and OHLC quality", () => {
  const bars = syntheticCandles().slice(0, 320);
  assert.deepEqual(parseCandleCsv(csvFrom(bars)), bars);
  assert.throws(() => parseCandleCsv("timestamp,close\n2026-01-01,100"), /минимум|300/i);
  assert.throws(() => parseCandleCsv(csvFrom(bars).replace("timestamp,open,high,low,close,volume", "time,open,high,low,close,volume")), /timestamp/i);
  const duplicate = [...bars];
  duplicate[10] = { ...bars[10], time: bars[9].time };
  assert.throws(() => parseCandleCsv(csvFrom(duplicate)), /время/i);
  const impossible = [...bars];
  impossible[5] = { ...bars[5], high: bars[5].low / 2 };
  assert.throws(() => parseCandleCsv(csvFrom(impossible)), /OHLC/i);
});

test("nine strategies are prespecified across three families", () => {
  assert.equal(FIXED_CANDIDATES.length, 9);
  assert.deepEqual([...new Set(FIXED_CANDIDATES.map((x) => x.family))], ["TREND", "BREAKOUT", "MEAN_REVERSION"]);
  assert.equal(new Set(FIXED_CANDIDATES.map((x) => x.id)).size, 9);
});

test("holdout is never read for validation metrics, signal scoring or peer correlations", () => {
  const base = syntheticCandles();
  const cutoff = Math.floor(base.length * 0.8);
  const poisoned = base.map((b, i) => i < cutoff ? b : {
    ...b, open: b.open * 1000, close: b.close * 1000,
    high: b.high * 1000, low: b.low * 1000,
  });
  const a = evaluateArena(base, "DEMO_SYNTHETIC", 11);
  const b = evaluateArena(poisoned, "DEMO_SYNTHETIC", 11);
  assert.deepEqual(a.strategies, b.strategies);
  assert.equal(a.sealedHoldoutBars, base.length - cutoff);
  assert.equal(a.developmentBars + a.validationBars + a.sealedHoldoutBars, base.length);
});

test("higher transaction costs cannot improve any fixed candidate on the same candles", () => {
  const bars = syntheticCandles();
  const free = evaluateArena(bars, "DEMO_SYNTHETIC", 0);
  const costly = evaluateArena(bars, "DEMO_SYNTHETIC", 60);
  for (let i = 0; i < free.strategies.length; i++) {
    assert.ok(costly.strategies[i].validationReturnPct <= free.strategies[i].validationReturnPct + 1e-9);
    assert.ok(costly.strategies[i].maxDrawdownPct >= 0);
    assert.ok(Number.isFinite(costly.strategies[i].validationReturnPct));
  }
});

test("results are never trade instructions, even after positive hypothetical returns", () => {
  const report = evaluateArena(syntheticCandles(), "DEMO_SYNTHETIC");
  assert.equal(report.engine, "alpha-factory-offline-v1");
  assert.equal(report.source, "DEMO_SYNTHETIC");
  assert.equal(report.strategies.length, 9);
  assert.ok(report.strategies.every((x) => x.state === "RESEARCH_ONLY"));
  assert.equal(Object.hasOwn(report, "allowLiveTrading"), false);
  assert.ok(report.riskStatement.includes("RESEARCH ONLY"));
});

test("small validation windows fail closed; invalid input is rejected", () => {
  const short = syntheticCandles().slice(0, 300);
  const r = evaluateArena(short, "USER_CSV", 9);
  assert.equal(r.validationBars, 60);
  assert.ok(r.strategies.every((x) => x.state === "INSUFFICIENT_SAMPLE"));
  assert.throws(() => evaluateArena(short.slice(0, 299), "USER_CSV"), /300/);
  assert.throws(() => evaluateArena(short, "USER_CSV", -1), /затраты/i);
  assert.throws(() => evaluateArena(short, "USER_CSV", Number.NaN), /затраты/i);
});

test("validation does not access future bars before end of validation", () => {
  const a = syntheticCandles();
  const k = Math.floor(a.length * .6) + 12;
  const changed = a.map((b, i) => i === k ? {
    ...b, open: b.open * 1.02, high: b.high * 1.02, low: b.low * 0.98,
    close: b.close * 1.02,
  } : b);
  const before = evaluateArena(a, "DEMO_SYNTHETIC");
  const after = evaluateArena(changed, "DEMO_SYNTHETIC");
  for (let i = 0; i < before.strategies.length; i++) {
    assert.deepEqual(before.strategies[i].equity.slice(0, 12), after.strategies[i].equity.slice(0, 12));
  }
});
