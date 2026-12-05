import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { analyzeAutoChart, AUTO_CHART_INTERVALS } from "../src/domain/auto-chart-analysis.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import { buildChartIntelligence, chartSliceKey } from "../src/domain/chart-intelligence.ts";
import { buildChartScenarios } from "../src/domain/chart-scenarios.ts";
import { buildVetoNow } from "../src/domain/veto-charts-now.ts";
import { resolveWatchSelectedLevel } from "../src/domain/veto-charts-watch-center.ts";
import { LANDING_BTC_WAIT_CASE } from "../src/domain/veto-landing-btc-archive.ts";
import { createScenarioWatch } from "../src/domain/veto-charts-scenario-watch.ts";

const request = JSON.parse(readFileSync(new URL(
  "./fixtures/charts-hyperliquid-request.json", import.meta.url), "utf8"));
const capture = request.req.endTime;
const symbol = "BTC";
const interval = "4h";
const raw = JSON.parse(readFileSync(new URL(
  "./fixtures/charts-hyperliquid-btc-4h.json", import.meta.url), "utf8"));
const candles = raw.map(bar => ({
  openTime: Number(bar.t), closeTime: Number(bar.T),
  open: Number(bar.o), high: Number(bar.h), low: Number(bar.l),
  close: Number(bar.c), volume: Number(bar.v), trades: Number(bar.n),
}));

function observedContext(rows = candles, observedAt = capture) {
  const result = analyzeAutoChart(rows, interval, observedAt);
  const structure = analyzeChartStructure(result);
  const asOf = result.lastCloseTime == null ? observedAt : result.lastCloseTime + 1;
  const objects = buildChartIntelligence(result, structure, symbol, interval, asOf);
  return {
    symbol, interval, asOf, result, structure, objects,
    replaying: false, selectedObjectId: null,
  };
}

test("recorded Hyperliquid BTC/4h runs as a closed-candle evidence pipeline", () => {
  assert.equal(request.type, "candleSnapshot");
  assert.equal(request.req.coin, symbol);
  assert.equal(request.req.interval, interval);
  assert.equal(raw.length, 241);
  const context = observedContext();
  assert.equal(context.result.status, "READY");
  assert.equal(context.result.rows.length, 240,
    "Partial latest candle cannot contaminate observed structure");
  assert.ok(context.result.lastCloseTime < capture);
  assert.ok(context.result.lastCloseTime + AUTO_CHART_INTERVALS[interval] >= capture,
    "The latest closed source candle must be fresh at captured request time");
  assert.ok(context.result.supports.length + context.result.resistances.length >= 1);
  assert.ok(context.objects.some(x =>
    x.kind === "support_zone" || x.kind === "resistance_zone"));
});

test("recorded BTC conditions connect exactly through AutoStructure, scenario evidence, NOW and Watch", () => {
  const context = observedContext();
  const scenarios = buildChartScenarios(context);
  const sliceKey = chartSliceKey(context);
  const now = buildVetoNow(context.result, scenarios, false, sliceKey);
  assert.equal(now.state, "LIVE");
  assert.equal(now.reason, "READY");
  assert.ok(now.nearest, "Recorded closed bars must produce at least one evidence-backed boundary");
  assert.equal(now.nearest.watchable, true,
    "Displayed Follow must correspond to a unique current confirmed pivot");
  const nearest = now.nearest;
  const selection = (nearest.direction === "ABOVE" ? "resistance:" : "support:") +
    nearest.trigger;
  const level = resolveWatchSelectedLevel(
    [...context.result.supports, ...context.result.resistances],
    selection, context.result.lastCloseTime,
  );
  assert.ok(level, "No near-price substitute for the scenario level is allowed");
  assert.equal(level.price, nearest.trigger);
  const watch = createScenarioWatch({
    id: "recorded-source-only", symbol, interval,
    level, confirmationBars: 2,
    createdAt: capture, anchorCloseTime: context.result.lastCloseTime,
  });
  assert.ok(watch);
  assert.equal(watch.source, "LOCAL_ONLY");
  assert.equal(watch.status, "WATCHING");
  assert.equal(watch.threshold, nearest.trigger);
  assert.equal(watch.confirmedAt, null,
    "A newly created watch is NOT a proven future market event");
});

test("stale recorded market source withholds VETO NOW and fresh Watch creation", () => {
  const later = capture + 4 * AUTO_CHART_INTERVALS[interval];
  const context = observedContext(candles, later);
  assert.equal(context.result.status, "STALE");
  const now = buildVetoNow(context.result,
    buildChartScenarios(context), false, chartSliceKey(context));
  assert.equal(now.state, "WITHHELD");
  assert.equal(now.nearest, null);
});

test("landing example reports the outcome of two actual subsequent Hyperliquid closes", () => {
  const cutoff = Date.parse("2026-10-28T12:00:00Z");
  const historical = observedContext(candles.filter(bar => bar.closeTime < cutoff), cutoff);
  const now = buildVetoNow(historical.result, buildChartScenarios(historical),
    false, chartSliceKey(historical));
  assert.equal(now.latestClose, 81303);
  assert.equal(now.direction, "RANGE");
  assert.equal(now.nearest?.direction, "BELOW");
  // Current Wilder ATR clusters are recomputed from the closed prefix;
  // the separately published landing archive retains its frozen threshold.
  assert.equal(now.nearest?.trigger, 80927.25);
  assert.ok(historical.result.supports.some(level=>level.price===now.nearest?.trigger));
  assert.equal(now.nearest?.scenario.confirmation, "TWO_FUTURE_CONSECUTIVE_CLOSES");
  const following = candles.filter(bar => bar.closeTime >= cutoff && bar.closeTime < capture).slice(0, 2);
  assert.deepEqual(following.map(bar => bar.close), [80535, 81579]);
  assert.ok(LANDING_BTC_WAIT_CASE);
  assert.equal(LANDING_BTC_WAIT_CASE.support.price, 81171);
  assert.ok(LANDING_BTC_WAIT_CASE.closes[1].close < LANDING_BTC_WAIT_CASE.support.price);
  assert.ok(LANDING_BTC_WAIT_CASE.closes[2].close > LANDING_BTC_WAIT_CASE.support.price);
  assert.deepEqual(LANDING_BTC_WAIT_CASE.closes.map(bar => bar.close), [81303, 80535, 81579]);
  assert.equal(LANDING_BTC_WAIT_CASE.closes[0].closeTime + 1, cutoff);
  const landing = readFileSync(new URL("../src/components/charts/veto-landing-product-scenes.tsx", import.meta.url), "utf8");
  assert.match(landing, /const episode = LANDING_BTC_WAIT_CASE/);
  assert.match(landing, /The two-close rule failed\. No trade was modeled in this case\./);
});

test("recorded candle corrections retire previously observed scenario context", () => {
  const before = observedContext();
  const scenarios = buildChartScenarios(before);
  const last = candles.at(-1);
  // The final recorded candle is still open at the capture time; correcting
  // an already CLOSED bar is what must invalidate the old analysis receipt.
  const corrected = candles.map((bar, index) =>
    index === candles.length - 2
      ? { ...bar, close: bar.close + 1 } : bar);
  const after = observedContext(corrected);
  assert.notEqual(chartSliceKey(after), chartSliceKey(before));
  const now = buildVetoNow(after.result, scenarios, false, chartSliceKey(after));
  assert.equal(now.state, "LIVE");
  assert.equal(now.nearest, null,
    "A previously observed price condition cannot survive a changed candle revision");
  assert.equal(last.closeTime >= capture, true);
});
