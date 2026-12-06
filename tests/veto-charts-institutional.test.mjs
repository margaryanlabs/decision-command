import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeAutoChart } from "../src/domain/auto-chart-analysis.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import { buildChartIntelligence, chartContextKey, chartSliceKey, isCurrentChartAction } from "../src/domain/chart-intelligence.ts";
import { buildChartScenarios, challengeChartScenario, scenarioChallengeLabel } from "../src/domain/chart-scenarios.ts";
import { buildScenarioResearch } from "../src/domain/chart-scenario-research.ts";
import { askChartEvidence, runChartTool } from "../src/domain/chart-analyst-tools.ts";
import { chartWindow, chartFutureBars, zoomChartViewportAt } from "../src/domain/chart-viewport.ts";

// Attributed recorded exchange data. Never a fallback for the product feed.
const raw = JSON.parse(readFileSync(new URL("./fixtures/charts-hyperliquid-btc-4h.json", import.meta.url)));
const capture = JSON.parse(readFileSync(new URL("./fixtures/charts-hyperliquid-request.json", import.meta.url))).req.endTime;
const bars = raw.map((c) => ({ openTime: c.t, closeTime: c.T, open: +c.o,
  high: +c.h, low: +c.l, close: +c.c, volume: +c.v, trades: c.n }));
function contextAt(time = capture, source = bars) {
  const result = analyzeAutoChart(source, "4h", time);
  const structure = analyzeChartStructure(result);
  const asOf = result.lastCloseTime + 1;
  return { symbol: "BTC", interval: "4h", asOf, result, structure,
    objects: buildChartIntelligence(result, structure, "BTC", "4h", asOf),
    replaying: time !== capture, selectedObjectId: null };
}

test("three scenario research contracts cite observed boundaries and never invent performance", () => {
  const context = contextAt();
  const result = buildScenarioResearch(context);
  assert.deepEqual(result.map((s) => s.direction), ["bullish", "bearish", "neutral"]);
  assert.equal(result.filter((s) => s.state === "CONDITIONAL").length, 3,
    "the captured market must substantiate both boundaries and a range");
  for (const s of result) {
    assert.equal(s.probability, null);
    assert.equal(s.historicalPerformance, null);
    assert.equal(s.horizonBars, 12);
    assert.equal(s.scheduledReviewAt, context.result.lastCloseTime + 12 * 14_400_000);
    for (const id of s.evidenceIds) {
      const object = context.objects.find((o) => o.id === id);
      assert.ok(object && object.confirmedAt <= context.asOf);
    }
  }
  const range = result[2];
  assert.ok(range.lower < context.result.latestPrice && context.result.latestPrice < range.upper);
});

test("missing/stale/one-sided scenario data abstains without inventing opposite invalidation", () => {
  const c = contextAt();
  for (const status of ["STALE", "INSUFFICIENT"]) {
    assert.ok(buildScenarioResearch({ ...c, result: { ...c.result, status } })
      .every((s) => s.state === "UNAVAILABLE" && s.evidenceIds.length === 0));
  }
  const oneSide = { ...c, objects: c.objects.filter((o) => o.kind === "resistance_zone") };
  const research = buildScenarioResearch(oneSide);
  assert.equal(research[0].state, "CONDITIONAL");
  assert.equal(research[0].scenario.invalidation, null);
  assert.equal(research[1].state, "UNAVAILABLE");
  assert.equal(research[2].state, "UNAVAILABLE");
  assert.equal(research[2].lower, null);
});

test("scenario boundary guard rejects foreign, unconfirmed, future and missing reference objects", () => {
  const c = contextAt();
  const zone = c.objects.find((o) => o.kind === "resistance_zone");
  assert.ok(zone);
  for (const change of [{ symbol: "ETH" }, { interval: "1h" }, { state: "CANDIDATE" },
    { state: "BROKEN" }, { confirmedAt: c.asOf + 1 }, { price: Infinity },
    { candleRefs: [c.asOf + 100] }, { anchors: [] },
    { anchors: zone.anchors.map((a) => ({ ...a, confirmedAt: c.asOf + 1 })) }]) {
    const invalid = { ...zone, ...change };
    assert.ok(buildChartScenarios({ ...c, objects: [invalid] }).every((s) => s.state === "ABSTAIN"),
      JSON.stringify(change));
  }
});

test("historical scenario research is prefix-invariant and excludes later confirmations", () => {
  const prefix = bars.filter((b) => b.closeTime <= capture).slice(0, -35);
  const time = prefix.at(-1).closeTime + 1;
  const truncated = contextAt(time, prefix);
  const withFuture = contextAt(time, bars);
  assert.deepEqual(buildScenarioResearch(withFuture), buildScenarioResearch(truncated));
  assert.deepEqual(withFuture.objects, truncated.objects);
  assert.ok(withFuture.objects.every((o) => o.confirmedAt <= time));
});

test("panning and active scenario changes retire Ask actions without changing market slice identity", () => {
  const c = contextAt();
  const window = chartWindow(c.result.rows, { count: 40, endTime: null });
  const a = { ...c, visibleWindow: { firstCloseTime: window.rows[0].closeTime,
    lastCloseTime: window.rows.at(-1).closeTime, bars: 40, futureBars: 9 } };
  const action = { type: "layers", layer: "ema", enabled: true, contextKey: chartContextKey(a) };
  assert.equal(isCurrentChartAction(action, a), true);
  for (const b of [{ ...a, visibleWindow: { ...a.visibleWindow, futureBars: 15 } },
    { ...a, visibleWindow: { ...a.visibleWindow, bars: 30 } },
    { ...a, activeScenarioId: "new-scenario" }]) {
    assert.equal(chartSliceKey(a), chartSliceKey(b));
    assert.notEqual(chartContextKey(a), chartContextKey(b));
    assert.equal(isCurrentChartAction(action, b), false);
  }
});

test("Ask VETO scopes answers to the selected scenario and cites its exact evidence", () => {
  const c = contextAt();
  const scenarios = buildChartScenarios(c).filter((s) => s.state === "CONDITIONAL");
  const active = scenarios.find((s) => s.direction === "ABOVE");
  const context = { ...c, activeScenarioId: active.id };
  const reply = askChartEvidence("What invalidates the current scenario?", context, false);
  assert.equal(reply.tool, "get_scenarios");
  const challenge = challengeChartScenario(context,active);
  assert.notEqual(challenge.state,"UNAVAILABLE");
  assert.equal(reply.evidence.length, 1 + challenge.issues.length);
  assert.deepEqual(reply.evidence.slice(1),challenge.issues.map(issue=>"Scenario challenge: "+scenarioChallengeLabel(issue,false)));
  assert.ok(reply.evidence[0].includes(String(active.trigger)));
  assert.ok(reply.evidence[0].includes(String(active.invalidation)));
  assert.deepEqual(new Set(reply.evidenceIds), new Set([active.evidenceObjectId, active.opposingEvidenceObjectId]));
  const alternative = askChartEvidence("What are alternative scenarios?", context, false);
  const other=scenarios.find((s) => s.id !== active.id);
  const otherChallenge=challengeChartScenario(context,other);
  assert.notEqual(otherChallenge.state,"UNAVAILABLE");
  assert.equal(alternative.evidence.length, 1 + otherChallenge.issues.length);
  assert.ok(alternative.evidence[0].includes(String(other.trigger)));
  assert.deepEqual(alternative.evidence.slice(1),otherChallenge.issues.map(issue=>"Scenario challenge: "+scenarioChallengeLabel(issue,false)));
});

test("Ask distinguishes visible history from full-slice analysis and refuses invented hourly data", () => {
  const c = { ...contextAt(), visibleWindow: { firstCloseTime: 1, lastCloseTime: 2, bars: 20, futureBars: 8 } };
  const slice = runChartTool({ name: "get_market_slice" }, c);
  assert.equal(slice.data.visibleWindow.bars, 20);
  assert.equal(slice.data.analysisScope, "FULL_CLOSED_SLICE");
  const reply = askChartEvidence("What is in the visible window?", c, false);
  assert.ok(reply.evidence.some((s) => s.includes("20 visible closed bars")));
  assert.ok(askChartEvidence("What changed in the last hour?", c, false).conclusion.includes("cannot resolve"));
  const unavailable = askChartEvidence("What confirms growth?", { ...c, result: { ...c.result, status: "STALE" } }, false);
  assert.equal(unavailable.action, null);
  assert.deepEqual(unavailable.evidenceIds, []);
});

test("future padding preserves the actual candle under wheel and moving pinch anchors", () => {
  const rows = contextAt().result.rows;
  const view = { count: 120, endTime: null, futureBars: 26 };
  const before = chartWindow(rows, view);
  for (const [factor, source, target] of [[0.8, 0.6, 0.6], [1.25, 0.6, 0.6], [0.8, 0.55, 0.5], [1.25, 0.4, 0.7]]) {
    const focus = Math.min(before.end, before.start + Math.floor(source * (before.rows.length + 26)));
    const next = zoomChartViewportAt(rows, view, factor, source, target);
    const after = chartWindow(rows, next);
    const span = after.rows.length + chartFutureBars(next, rows);
    const position = (focus - after.start + 0.5) / span;
    assert.ok(Math.abs(position - target) <= 2 / span,
      JSON.stringify({ factor, source, target, position, next }));
    assert.ok(after.end <= rows.length - 1);
    assert.ok(after.rows.every((bar) => rows.includes(bar)));
  }
});
