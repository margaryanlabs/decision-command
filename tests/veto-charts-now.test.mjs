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
    latestPrice: 100, closeToOpenPct: 1.25, closeToPrevClosePct: 0.8,
    regimeReturn20BarsPct: 6.5, lastChangePct: 6.5, direction: "RANGE",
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
  ], false, "test");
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
  ], false, "test");
  assert.equal(now.nearest?.direction, "BELOW");
  assert.equal(now.alternatives[0]?.phase, "BEYOND_BOUNDARY_UNCONFIRMED");
});
test("historical replay stays explicitly historical, never a live follow action", () => {
  const now = buildVetoNow(market(), [scenario()], true, "test");
  assert.equal(now.state, "HISTORICAL");
  assert.equal(now.nearest?.trigger, 102); // historical observation, not prediction
});
test("stale/insufficient data must withhold both conclusions and condition", () => {
  for (const status of ["STALE", "INSUFFICIENT"]) {
    const now = buildVetoNow(market({ status }), [scenario()], false, "test");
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
    const now = buildVetoNow(market(invalid), [scenario()], false, "test");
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
  ], false, "test");
  assert.equal(now.nearest, null);
  assert.deepEqual(now.alternatives, []);
});
test("deduplicates equal evidence thresholds and works when ATR is unavailable", () => {
  const now = buildVetoNow(market({ atr14: null }), [
    scenario("ABOVE", 102), scenario("ABOVE", 102, { id: "duplicated" }),
  ], false, "test");
  assert.equal(now.nearest?.distanceAtr, null);
  assert.equal(now.alternatives.length, 0);
});
test("VETO NOW is wired to live source, contextual prefill and history guard", () => {
  const terminal = readFileSync(new URL("../src/components/charts/veto-terminal-v18.tsx", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/components/charts/veto-watch-center.css", import.meta.url), "utf8");
  assert.match(terminal, /buildVetoNow\(result, scenarios, replaying, sliceKey\)/);
  assert.match(terminal, /data-v30-now/);
  assert.match(terminal, /now.state !== "LIVE"/);
  assert.match(terminal, /onFollowScenario\(followable\.scenario\)/);
  assert.match(terminal, /!followable/);
  assert.match(terminal, /data-v40-watch-target/);
  assert.match(terminal, /data-watch-trigger=\{followable\?\.trigger/);
  assert.match(terminal, /data-watch-direction=\{followable\?\.direction/);
  assert.match(terminal, /followingAlternative/);
  assert.match(shell, /watchFollowRequest=\{watchFollowRequest\}/);
  assert.match(shell, /sliceKey=\{activeChartSliceKey\}/);
  // All Watch entry points use the same guarded callback; formatting is not authority.
  assert.match(shell, /const followDecisionScenario\s*=\s*\(candidate:\s*ChartScenario\)\s*=>\s*\{\s*if\s*\(\s*replaying\s*\|\|\s*!ready\s*\|\|\s*candidate\.state\s*!==\s*"CONDITIONAL"\s*\|\|\s*candidate\.contextKey\s*!==\s*chartSliceKey\(context\)\s*\)\s*return\s*;/);
  assert.match(shell, /onFollowScenario=\{followDecisionScenario\}/);
  assert.match(shell, /onWatch=\{followDecisionScenario\}/);
  // Shared resolver owns candle-revision and exact-pivot checks for both
  // entry points; inline duplicated context guard is intentionally retired.
  assert.match(panel, /resolveChartScenarioWatchPrefill\(/);
  assert.equal((panel.match(/resolveChartScenarioWatchPrefill\(/g) ?? []).length, 2);
  assert.match(panel, /watchPrefill/);
  assert.match(styles, /data-theme/);
});

test("foreign and revised candle slices cannot surface an apparently current condition", () => {
  const result = buildVetoNow(market(), [
    scenario("ABOVE", 103, { contextKey: "different-candle-revision" }),
  ], false, "test");
  assert.equal(result.state, "LIVE");
  assert.equal(result.nearest, null);
  assert.equal(result.alternatives.length, 0);
});
test("non-finite overflow distances never become a displayed level", () => {
  const hugeBars = bars.map((bar) => ({ ...bar, close: 1e-300 }));
  const snapshot = buildVetoNow(market({
    rows: hugeBars,
    latestPrice: 1e-300,
  }), [scenario("ABOVE", 1e308)], false, "test");
  assert.equal(snapshot.state, "LIVE");
  assert.equal(snapshot.nearest, null);
});

test("out-of-range yet safe-integer candle time abstains without crashing the date formatter", () => {
  const unrenderable = 9_000_000_000_000_000;
  const now = buildVetoNow(market({
    lastCloseTime: unrenderable,
    rows: [...bars.slice(0, -1), { ...bars.at(-1), closeTime: unrenderable }],
  }), [scenario()], false, "test");
  assert.equal(now.state, "WITHHELD");
  assert.equal(now.lastCloseTime, null);
  assert.equal(now.nearest, null);
});

test("VETO NOW Follow is available only for a source-verified exact pivot", () => {
  const exact = { kind: "resistance", price: 102, touches: 3,
    firstTime: LAST - 8 * 3_600_000, lastTime: LAST,
    source: "confirmed_pivots" };
  const now = buildVetoNow(market({ resistances: [exact] }),
    [scenario("ABOVE", 102)], false, "test");
  assert.equal(now.nearest?.trigger, 102);
  assert.equal(now.nearest?.watchable, true);
});
test("VETO NOW disables Follow for a missing or corrected exact pivot", () => {
  const level = { kind: "resistance", price: 102.000001, touches: 3,
    firstTime: LAST - 8 * 3_600_000, lastTime: LAST,
    source: "confirmed_pivots" };
  const missing = buildVetoNow(market(),
    [scenario("ABOVE", 102)], false, "test");
  const corrected = buildVetoNow(market({ resistances: [level] }),
    [scenario("ABOVE", 102)], false, "test");
  assert.equal(missing.nearest?.trigger, 102);
  assert.equal(missing.nearest?.watchable, false);
  assert.equal(corrected.nearest?.watchable, false);
});
test("future or unverified pivot evidence cannot enable VETO NOW Follow", () => {
  const base = { kind: "support", price: 99, touches: 2,
    firstTime: LAST - 4 * 3_600_000, lastTime: LAST,
    source: "confirmed_pivots" };
  for (const pivot of [
    { ...base, lastTime: LAST + 3_600_000 },
    { ...base, source: "user_annotation" },
    { ...base, touches: 0 },
  ]) {
    const now = buildVetoNow(market({ supports: [pivot] }),
      [scenario("BELOW", 99)], false, "test");
    assert.equal(now.nearest?.watchable, false);
  }
});

test("VETO NOW Follow request waits for the actual open Scenario sheet", () => {
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const guard = panel.indexOf('!open || space !== "charts" || tab !== "scenarios"');
  const consume = panel.indexOf('handledFollowNonceRef.current = watchFollowRequest.nonce', guard);
  const prefill = panel.indexOf('setWatchPrefill(previous => ({', consume);
  assert.ok(guard > 0 && consume > guard && prefill > consume,
    "A closed/mobile panel must not lose a queued Follow shortcut");
  assert.match(panel, /watchFollowRequest, open, space, tab, context\.replaying/);
});

test("VETO NOW preserves nearest research boundary while identifying the next source-verified watchable one", () => {
  const verified = { kind: "resistance", price: 105, touches: 3,
    firstTime: LAST - 8 * 3_600_000, lastTime: LAST,
    source: "confirmed_pivots" };
  const now = buildVetoNow(market({ resistances: [verified] }), [
    scenario("ABOVE", 102), scenario("ABOVE", 105),
  ], false, "test");
  assert.equal(now.nearest?.trigger, 102,
    "The factual nearest condition must not silently be replaced");
  assert.equal(now.nearest?.watchable, false);
  assert.equal(now.followable?.trigger, 105,
    "Alternative must resolve the exact confirmed pivot");
  assert.equal(now.followable?.scenario.trigger, 105);
  assert.equal(now.alternatives[0]?.trigger, 105);
});

test("VETO NOW follows the nearest when verified; does not manufacture an alternative", () => {
  const verified = { kind: "support", price: 99, touches: 2,
    firstTime: LAST - 8 * 3_600_000, lastTime: LAST,
    source: "confirmed_pivots" };
  const now = buildVetoNow(market({ supports: [verified] }), [
    scenario("BELOW", 99), scenario("ABOVE", 104),
  ], false, "test");
  assert.equal(now.nearest?.trigger, 99);
  assert.equal(now.followable?.id, now.nearest?.id);
  const unavailable = buildVetoNow(market(), [
    scenario("BELOW", 99), scenario("ABOVE", 104),
  ], false, "test");
  assert.equal(unavailable.nearest?.trigger, 99);
  assert.equal(unavailable.followable, null);
  assert.equal(buildVetoNow(market({ status: "STALE" }), [
    scenario("BELOW", 99),
  ], false, "test").followable, null);
});

test("a forged or future-confirmed alternative cannot enable VETO NOW Follow", () => {
  const badPivot = { kind: "resistance", price: 105, touches: 2,
    firstTime: LAST - 8 * 3_600_000, lastTime: LAST + 3_600_000,
    source: "confirmed_pivots" };
  const now = buildVetoNow(market({ resistances: [badPivot] }), [
    scenario("ABOVE", 102), scenario("ABOVE", 105),
  ], false, "test");
  assert.equal(now.nearest?.trigger, 102);
  assert.equal(now.followable, null);
});


test("VETO NOW does not mislabel the 20-bar regime as the latest candle",()=>{
  const result=buildVetoNow(market({closeToOpenPct:0.6134,
    regimeReturn20BarsPct:8.99,lastChangePct:8.99}),[],false,"test");
  assert.equal(result.state,"LIVE");
  assert.equal(result.changePct,0.6134);
  assert.notEqual(result.changePct,8.99);
  const unknown=buildVetoNow(market({closeToOpenPct:null,
    regimeReturn20BarsPct:8.99,lastChangePct:8.99}),[],false,"test");
  assert.equal(unknown.changePct,null,
    "A missing current-bar return must never fall back to a different interval");
});
