import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  VETO_MEMORY_INTERVAL_MS,
  prepareProspectiveSnapshot,
  assessProspectiveHypothesis,
  isSupportedProspectiveCaptureSymbol,
} from "../src/domain/chart-prospective-memory.ts";

const step = VETO_MEMORY_INTERVAL_MS["5m"];
const start = 1_800_000_000_000;
const rows = (count = 65, price = 100, from = start) =>
  Array.from({length: count}, (_, i) => ({
    openTime: from + i * step,
    closeTime: from + (i + 1) * step,
    open: price, high: price + 2, low: price - 2,
    close: price, volume: 100,
  }));
const bullish = {
  direction: "bullish", trigger: 120, invalidation: 90,
  lower: 90, upper: 120, evidenceIds: ["BTC:5m:resistance:1"],
  method: "veto-scenario-research/11.0", horizonBars: 12,
};
const neutral = {
  direction: "neutral", trigger: null, invalidation: null,
  lower: 90, upper: 120, evidenceIds: ["support", "resistance"],
  method: "veto-scenario-research/11.0", horizonBars: 12,
};
const make = (extra = {}) => {
  const bars = rows();
  return {
    symbol: "BTC", interval: "5m", status: "READY",
    issuedAtMs: bars.at(-1).closeTime + 10_000,
    observedCloseMs: bars.at(-1).closeTime,
    observedPrice: 100, sourceBars: bars,
    hypotheses: [bullish, neutral], ...extra,
  };
};
const future = (prices) => {
  const origin = make().observedCloseMs;
  return prices.map((close, i) => ({
    openTime: origin + i * step,
    closeTime: origin + (i + 1) * step,
    open: close, high: close + 2, low: close - 2, close, volume: 120,
  }));
};
test("records only evidence-backed, server-clock, current closed-candle research", () => {
  const capture = prepareProspectiveSnapshot(make());
  assert.ok(capture);
  assert.equal(capture.method, "veto-market-memory/1.0");
  assert.equal(capture.source, "Hyperliquid/candleSnapshot");
  assert.equal(capture.hypotheses.length, 2);
  assert.equal(capture.horizonBars, 12);
  assert.equal(capture.sourceBars.at(-1).closeTime, capture.observedCloseMs);
  assert.equal(capture.hypotheses[0].evidenceIds[0], bullish.evidenceIds[0]);
});
test("rejects stale, future, malformed and contradictory captured bars", () => {
  const baseline = make();
  assert.equal(prepareProspectiveSnapshot(make({status: "STALE"})), null);
  assert.equal(prepareProspectiveSnapshot(make({issuedAtMs: baseline.issuedAtMs + step * 3})), null);
  assert.equal(prepareProspectiveSnapshot(make({issuedAtMs: baseline.observedCloseMs})), null);
  assert.equal(prepareProspectiveSnapshot(make({observedPrice: 101})), null);
  const gap = rows();
  gap[15] = {...gap[15], closeTime: gap[15].closeTime + 1};
  assert.equal(prepareProspectiveSnapshot(make({sourceBars: gap})), null);
  assert.equal(prepareProspectiveSnapshot(make({sourceBars: rows(64)})), null);
  assert.equal(prepareProspectiveSnapshot(make({symbol: "DOGE"})), null);
});
test("rejects unsupported sources of confidence and forged hypotheses", () => {
  assert.equal(prepareProspectiveSnapshot(make({hypotheses: [
    {...bullish, evidenceIds: []},
  ]})), null);
  assert.equal(prepareProspectiveSnapshot(make({hypotheses: [
    bullish, bullish,
  ]})), null);
  assert.equal(prepareProspectiveSnapshot(make({hypotheses: [
    {...bullish, trigger: 95},
  ]})), null);
  assert.equal(prepareProspectiveSnapshot(make({hypotheses: [
    {...neutral, upper: 95},
  ]})), null);
  assert.equal(prepareProspectiveSnapshot(make({hypotheses: [
    {...bullish, method: "made-up-method"},
  ]})), null);
});
test("future observations are pending until horizon, then evaluate chronologically", () => {
  const snapshot = prepareProspectiveSnapshot(make());
  assert.ok(snapshot);
  const bars = future([100, 122, 123, 125, 130, 132, 133, 135, 130, 127, 123, 124]);
  assert.equal(assessProspectiveHypothesis({
    snapshot, hypothesis: snapshot.hypotheses[0],
    futureBars: bars, evaluatedAtMs: snapshot.issuedAtMs + 5 * step,
  }), "PENDING");
  assert.equal(assessProspectiveHypothesis({
    snapshot, hypothesis: snapshot.hypotheses[0],
    futureBars: bars, evaluatedAtMs: snapshot.observedCloseMs + 12 * step + 1000,
  }), "TRIGGERED");
});
test("invalidation is not scored as successful trigger", () => {
  const snapshot = prepareProspectiveSnapshot(make());
  assert.ok(snapshot);
  const before = future([85, 85, 125, 125, 125, 125, 125, 125, 125, 125, 125, 125]);
  const after = future([125, 125, 85, 125, 125, 125, 125, 125, 125, 125, 125, 125]);
  const assess = (futureBars) => assessProspectiveHypothesis({
    snapshot, hypothesis: snapshot.hypotheses[0],
    futureBars, evaluatedAtMs: snapshot.observedCloseMs + 12 * step + 1000,
  });
  assert.equal(assess(before), "INVALIDATED_BEFORE_TRIGGER");
  assert.equal(assess(after), "TRIGGERED_THEN_INVALIDATED");
  assert.equal(assess(future(Array(12).fill(100))), "NOT_TRIGGERED");
});
test("missing or noncontiguous future data is censored, not a loss", () => {
  const snapshot = prepareProspectiveSnapshot(make());
  assert.ok(snapshot);
  const end = snapshot.observedCloseMs + 12 * step + 1000;
  const assess = (futureBars) => assessProspectiveHypothesis({
    snapshot, hypothesis: snapshot.hypotheses[0], futureBars, evaluatedAtMs: end,
  });
  assert.equal(assess(future(Array(11).fill(125))), "CENSORED");
  const broken = future(Array(12).fill(125));
  broken[3] = {...broken[3], closeTime: broken[3].closeTime + 1};
  assert.equal(assess(broken), "CENSORED");
  const bad = future(Array(12).fill(125));
  bad[2] = {...bad[2], close: Number.NaN};
  assert.equal(assess(bad), "CENSORED");
});
test("neutral condition is descriptive and only holds inside both bounds", () => {
  const snapshot = prepareProspectiveSnapshot(make());
  assert.ok(snapshot);
  const end = snapshot.observedCloseMs + 12 * step + 1000;
  const assess = (p) => assessProspectiveHypothesis({
    snapshot, hypothesis: snapshot.hypotheses[1],
    futureBars: future(p), evaluatedAtMs: end,
  });
  assert.equal(assess(Array(12).fill(100)), "RANGE_HELD");
  assert.equal(assess([100,100,100,100,100,122,100,100,100,100,100,100]), "RANGE_BROKEN");
});

test("prospective Market Memory advertises BTC/ETH/SOL scope even when charts display more markets", () => {
  for (const coin of ["BTC", "ETH", "SOL"]) assert.equal(isSupportedProspectiveCaptureSymbol(coin), true);
  for (const coin of ["DOGE", "HYPE", "@107", "PURR/USDC", "../BTC", null])
    assert.equal(isSupportedProspectiveCaptureSymbol(coin), false);
  const ui = readFileSync(new URL("../src/components/charts/veto-charts-prospective-memory.tsx", import.meta.url), "utf8");
  assert.match(ui, /const captureSupported = context \? isSupportedProspectiveCaptureSymbol\(context\.symbol\) : false/);
  assert.match(ui, /if \(!context \|\| !captureSupported \|\| !writeEnabled/);
  assert.match(ui, /disabled=\{!captureSupported \|\| !writeEnabled/);
  assert.match(ui, /Серверная фиксация гипотез пока поддерживает только BTC, ETH и SOL/);
});
