import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildVetoNow } from "../src/domain/veto-charts-now.ts";

const LAST = 1_780_000_000_000;
const bars = Array.from({ length: 60 }, (_, index) => ({
  openTime: LAST - (60 - index) * 3_600_000,
  closeTime: LAST - (59 - index) * 3_600_000,
  open: 100, high: 106, low: 94, close: 100,
  volume: 500, trades: 30,
}));
function market(patch = {}) {
  return {
    status: "READY", rows: bars, lastCloseTime: LAST,
    latestPrice: 100, lastChangePct: 1.25, direction: "RANGE",
    atr14: 2, rsi14: 49, ema20: [], ema50: [],
    supports: [], resistances: [], fibonacci: [],
    confirmedHighs: [], confirmedLows: [], swing: null,
    ...patch,
  };
}
function scenario(direction = "ABOVE", trigger = 102, patch = {}) {
  return {
    id: direction + "-" + trigger,
    category: "PRIMARY", direction, trigger,
    confirmation: "TWO_FUTURE_CONSECUTIVE_CLOSES",
    invalidation: 97, horizonBars: 12, createdAt: LAST,
    source: "RECONSTRUCTED_CANDLE_SLICE",
    algorithmVersion: "veto-conditional-scenarios/10.1",
    state: "CONDITIONAL", evidenceObjectId: "verified-object",
    opposingEvidenceObjectId: "other-object",
    contextKey: "test", historicalOutcome: null, ...patch,
  };
}

test("VETO NOW uses only observed closed-candle evidence and the nearest approaching condition", () => {
  const now = buildVetoNow(market(), [
    scenario("ABOVE", 105), scenario("BELOW", 99), scenario("ABOVE", 102),
  ], false);
  assert.equal(now.state, "LIVE");
  assert.equal(now.reason, "READY");
  assert.equal(now.nearest?.trigger, 99);
  assert.equal(now.nearest?.direction, "BELOW");
  assert.equal(now.nearest?.phase, "APPROACHING");
  assert.equal(now.nearest?.distancePct, 1);
  assert.equal(now.nearest?.distanceAtr, 0.5);
  assert.equal(now.lastCloseTime, LAST);
  assert.equal(now.changePct, 1.25);
  assert.equal(Object.hasOwn(now, "probability"), false);
});
test("already crossed boundaries are NOT presented as a pending breakout", () => {
  const now = buildVetoNow(market(), [
    scenario("ABOVE", 99), scenario("BELOW", 98),
  ], false);
  assert.equal(now.nearest?.direction, "BELOW");
  assert.equal(now.alternatives[0]?.phase, "BEYOND_BOUNDARY_UNCONFIRMED");
});
test("historical replay stays explicitly historical, never a live follow action", () => {
  const now = buildVetoNow(market(), [scenario()], true);
  assert.equal(now.state, "HISTORICAL");
  assert.equal(now.nearest?.trigger, 102); // historical observation, not prediction
});
test("stale/insufficient data must withhold both conclusions and condition", () => {
  for (const status of ["STALE", "INSUFFICIENT"]) {
    const now = buildVetoNow(market({ status }), [scenario()], false);
    assert.equal(now.state, "WITHHELD");
    assert.equal(now.reason, status);
    assert.equal(now.nearest, null);
    assert.equal(now.latestClose, null);
    assert.equal(now.observedBars, 0);
  }
});
test("invalid price, missing or inconsistent last candle cannot produce VETO NOW", () => {
  for (const invalid of [
    { latestPrice: NaN }, { latestPrice: 0 }, { lastCloseTime: null },
    { lastCloseTime: LAST - 1 }, { rows: bars.slice(0, 58) },
    { rows: [...bars.slice(0,-1), {...bars.at(-1), close: 101}] },
  ]) {
    const now = buildVetoNow(market(invalid), [scenario()], false);
    assert.equal(now.state, "WITHHELD");
    assert.equal(now.nearest, null);
  }
});
test("abstains from unverified, future-created, invalid-price and fabricated conditions", () => {
  const now = buildVetoNow(market(), [
    scenario("ABOVE", 102, { evidenceObjectId: null }),
    scenario("BELOW", 98, { createdAt: LAST + 2 }),
    scenario("ABOVE", 101, { trigger: NaN }),
    scenario("BELOW", 99, { source: "USER_TEXT" }),
    scenario("ABOVE", 104, { state: "ABSTAIN" }),
    scenario("ABOVE", 106, { confirmation: "UNAVAILABLE" }),
  ], false);
  assert.equal(now.nearest, null);
  assert.deepEqual(now.alternatives, []);
});
test("deduplicates equal evidence thresholds and works when ATR is unavailable", () => {
  const now = buildVetoNow(market({ atr14: null }), [
    scenario("ABOVE", 102), scenario("ABOVE", 102, { id: "duplicated" }),
  ], false);
  assert.equal(now.nearest?.distanceAtr, null);
  assert.equal(now.alternatives.length, 0);
});
test("VETO NOW is wired to live source, contextual prefill and history guard", () => {
  const terminal = readFileSync(new URL("../src/components/charts/veto-terminal-v18.tsx", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/components/charts/veto-watch-center.css", import.meta.url), "utf8");
  assert.match(terminal, /buildVetoNow\(result, scenarios, replaying\)/);
  assert.match(terminal, /data-v30-now/);
  assert.match(terminal, /now.state !== "LIVE"/);
  assert.match(terminal, /onFollowScenario\(nearest.scenario\)/);
  assert.match(shell, /watchFollowRequest=\{watchFollowRequest\}/);
  assert.match(shell, /candidate.contextKey !== chartSliceKey\(context\)/);
  assert.match(panel, /candidate.contextKey !== activeSliceKey/);
  assert.match(panel, /watchPrefill/);
  assert.match(styles, /data-theme/);
});
