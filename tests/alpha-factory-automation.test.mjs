import assert from "node:assert/strict";
import test from "node:test";
import { buildReadOnlySnapshot, validateKrakenSnapshot, PUBLIC_CANDLE_INTERVAL_MS } from "../src/lib/alpha-factory-automation.ts";
import { syntheticCandles } from "../src/lib/alpha-factory.ts";

function example() {
  const candles = syntheticCandles().slice(0, 720);
  const rows = candles.map((x) => [
    x.time / 1000, String(x.open), String(x.high), String(x.low),
    String(x.close), "0.0", "2.5", "12",
  ]);
  return {
    payload: { error: [], result: { XXBTZUSD: rows, last: 1234567 } },
    observedAt: candles[719].time + PUBLIC_CANDLE_INTERVAL_MS / 2,
  };
}

test("accepts valid historical Kraken OHLC, drops the forming candle unconditionally", () => {
  const { payload, observedAt } = example();
  const input = validateKrakenSnapshot(payload, observedAt);
  assert.equal(input.source, "KRAKEN_PUBLIC_SPOT_XBTUSD_1H");
  assert.equal(input.closedBars, 719);
  assert.equal(input.droppedUncommitted, true);
  assert.equal(input.candles.at(-1).time, Number(payload.result.XXBTZUSD[718][0]) * 1000);
  assert.equal(input.candles.length, 719);
});

test("the last uncommitted candle is excluded even when its price is manipulated", () => {
  const a = example(), b = example();
  b.payload.result.XXBTZUSD[719][4] = "999999999999";
  assert.deepEqual(validateKrakenSnapshot(a.payload, a.observedAt), validateKrakenSnapshot(b.payload, b.observedAt));
});

test("stale, gapped, duplicated, malformed and untrusted OHLC fail closed", () => {
  const base = example();
  assert.throws(() => validateKrakenSnapshot(base.payload, base.observedAt + 20 * PUBLIC_CANDLE_INTERVAL_MS), /stale/i);
  const gap = example();
  gap.payload.result.XXBTZUSD[240][0] = Number(gap.payload.result.XXBTZUSD[240][0]) + 3600;
  assert.throws(() => validateKrakenSnapshot(gap.payload, gap.observedAt), /gap|overlap/i);
  const impossible = example();
  impossible.payload.result.XXBTZUSD[301][2] = "1";
  assert.throws(() => validateKrakenSnapshot(impossible.payload, impossible.observedAt), /integrity/i);
  const unexpected = example();
  unexpected.payload.error = ["EGeneral:Internal error"];
  assert.throws(() => validateKrakenSnapshot(unexpected.payload, unexpected.observedAt), /error/i);
  const multiple = example();
  multiple.payload.result.ADAUSD = multiple.payload.result.XXBTZUSD;
  assert.throws(() => validateKrakenSnapshot(multiple.payload, multiple.observedAt), /one pair/i);
});

test("empty, short and invalid clock datasets fail closed", () => {
  const { payload, observedAt } = example();
  payload.result.XXBTZUSD = payload.result.XXBTZUSD.slice(0, 200);
  assert.throws(() => validateKrakenSnapshot(payload, observedAt), /301|Insufficient/);
  assert.throws(() => validateKrakenSnapshot({}, observedAt), /malformed/);
  assert.throws(() => validateKrakenSnapshot(example().payload, NaN), /clock/);
});

test("report locks all promotion and execution authority despite positive models", () => {
  const { payload, observedAt } = example();
  const intake = validateKrakenSnapshot(payload, observedAt);
  const report = buildReadOnlySnapshot(intake, "b".repeat(64), observedAt);
  assert.equal(report.permission, "RESEARCH_ONLY");
  assert.equal(report.executionPermission, "NONE");
  assert.equal(report.capitalPermission, "NONE");
  assert.equal(report.proposedModelPromotion, "BLOCKED");
  assert.equal(report.paperTradingStatus, "NOT_RUNNING");
  assert.equal(report.experiment.strategies.length, 9);
  assert.deepEqual(report.sensitivity.map((x) => x.scenarioCostBps), [0, 9, 25]);
  for (let i = 1; i < report.sensitivity.length; i++) {
    assert.ok(report.sensitivity[i].meanValidationReturnPct <= report.sensitivity[i - 1].meanValidationReturnPct + 1e-8);
  }
  assert.equal(report.dataProvenance.lastCandleExcluded, true);
  assert.throws(() => buildReadOnlySnapshot(intake, "bad", observedAt), /hash/);
});

test("snapshot does not consume or score the sealed holdout for a daily ranking", () => {
  const a = example(), b = example();
  const cutoff = Math.floor(719 * 0.8);
  for (let index = cutoff; index < 719; index++) {
    const row = b.payload.result.XXBTZUSD[index];
    for (const key of [1, 2, 3, 4]) row[key] = String(Number(row[key]) * 2);
  }
  const left = buildReadOnlySnapshot(validateKrakenSnapshot(a.payload, a.observedAt), "c".repeat(64), a.observedAt);
  const right = buildReadOnlySnapshot(validateKrakenSnapshot(b.payload, b.observedAt), "d".repeat(64), b.observedAt);
  assert.deepEqual(left.experiment.strategies, right.experiment.strategies);
  assert.deepEqual(left.sensitivity, right.sensitivity);
});
