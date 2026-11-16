import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { analyzeAutoChart, closedAutoChartCandles } from "../src/domain/auto-chart-analysis.ts";
import { layoutChartPriceLabels, layoutChartStructureBadges } from "../src/domain/chart-label-layout.ts";
import { chartStructureBreakVisual } from "../src/domain/chart-structure-visual.ts";
import { buildChartEventStudy, eventStudyPhase } from "../src/domain/chart-event-study.ts";
import { chartTimelineMarkers } from "../src/domain/chart-timeline-markers.ts";
import { chartScenarioRailMarkers, chartScenarioRailPrice, chartScenarioHitBox } from "../src/domain/chart-scenario-rail.ts";
import { createChartGestureFrameScheduler } from "../src/domain/chart-gesture-frames.ts";
import { compareChartEventStudy } from "../src/domain/chart-event-comparison.ts";
import { stepObservedCandleTime } from "../src/domain/chart-candle-navigation.ts";
import { searchChartCommands } from "../src/domain/chart-command-search.ts";
import { buildChartSourceReceipt, chartReceiptElapsed, chartReceiptUtc, isChartSourceFetchRecent, MAX_CHART_SOURCE_AGE_MS } from "../src/domain/chart-source-receipt.ts";
import { compareObservedCandles } from "../src/domain/chart-candle-comparison.ts";
import { buildChartReplayWindow } from "../src/domain/auto-chart-replay.ts";
import { isChartMemoryArchive, isChartMemoryObservation, MAX_CHART_MEMORY_OBSERVATIONS } from "../src/domain/chart-memory.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import {
  buildChartIntelligence,
  visibleChartObjects,
  chartObjectLabel,
  chartSliceKey,
  chartContextKey,
  isCurrentChartAction,
} from "../src/domain/chart-intelligence.ts";
import {
  buildChartScenarios,
  resolveChartScenarioSelection,
} from "../src/domain/chart-scenarios.ts";
import {
  scenarioWatchesForDisplay, createScenarioWatch, advanceScenarioWatch,
  auditConfirmedScenarioWatch, isScenarioWatchArchive,
} from "../src/domain/veto-charts-scenario-watch.ts";
import {
  runChartTool, askChartEvidence, parseChartToolRequest,
} from "../src/domain/chart-analyst-tools.ts";
import {
  emptyDrawingHistory,
  commitDrawingHistory,
  undoDrawingHistory,
  redoDrawingHistory,
  isManualChartDrawing,
  isSupportedManualDrawingStore,
  drawingsForChartSlice,
  renderableManualDrawings,
  moveManualDrawingAnchor,
  restoreDrawingHistories,
  flattenDrawingHistories,
  updateMarketDrawingHistory,
} from "../src/domain/chart-drawings.ts";
import {
  chartCandleInspection,
  chartEvidenceVisibleAt,
  chartObjectFocusViewport,
  chartWindow,
  chartFutureBars,
  panChartViewport,
  zoomChartViewport,
  zoomChartViewportAt,
} from "../src/domain/chart-viewport.ts";
const raw = JSON.parse(
  fs.readFileSync(new URL("./fixtures/charts-hyperliquid-btc-4h.json", import.meta.url)),
);
const capture = JSON.parse(
  fs.readFileSync(new URL("./fixtures/charts-hyperliquid-request.json", import.meta.url)),
).req.endTime;
const bars = raw.map((c) => ({
  openTime: c.t,
  closeTime: c.T,
  open: +c.o,
  high: +c.h,
  low: +c.l,
  close: +c.c,
  volume: +c.v,
  trades: c.n,
}));

test("mobile gesture scheduler coalesces rapid pointer moves to one viewport commit per frame", () => {
  let nextId = 0;
  const frames = new Map();
  const cancelled = [];
  const committed = [];
  const scheduler = createChartGestureFrameScheduler({
    request: (callback) => {
      const id = ++nextId;
      frames.set(id, callback);
      return id;
    },
    cancel: (id) => { cancelled.push(id); frames.delete(id); },
    commit: (viewport) => committed.push({ ...viewport }),
  });
  const original = { count: 40, endTime: null };
  scheduler.reset(original);
  for (let i = 0; i < 100; i++)
    scheduler.schedule({ count: 40, endTime: 1_000 + i });
  assert.equal(frames.size, 1, "one RAF for 100 touch moves");
  assert.equal(committed.length, 0, "never commit early on every pointer event");
  const [, frame] = [...frames.entries()][0];
  frames.clear();
  frame();
  assert.deepEqual(committed, [{ count: 40, endTime: 1_099 }],
    "the latest observed finger position is what gets committed");
  scheduler.schedule({ count: 40, endTime: 1_099 });
  assert.equal(frames.size, 0, "duplicate viewport must not schedule React work");
  scheduler.schedule({ count: 37, endTime: 1_135 });
  scheduler.schedule({ count: 36, endTime: 1_149 });
  assert.equal(frames.size, 1);
  scheduler.flush();
  assert.equal(frames.size, 0, "pointer-up cancels pending timer");
  assert.deepEqual(committed.at(-1), { count: 36, endTime: 1_149 },
    "pointer-up commits the exact final target without waiting a paint interval");
  assert.equal(committed.length, 2);
  assert.ok(cancelled.length > 0);
});
test("V13 touch pan into empty future time persists futureBars through the frame scheduler", () => {
  let nextId = 0;
  const frames = new Map();
  const committed = [];
  const scheduler = createChartGestureFrameScheduler({
    request(callback) {
      const id = ++nextId;
      frames.set(id, callback);
      return id;
    },
    cancel(id) { frames.delete(id); },
    commit(viewport) { committed.push({ ...viewport }); },
  });
  const rows = context().result.rows;
  const origin = { count: 40, endTime: null, futureBars: 8 };
  scheduler.reset(origin);
  // The observed candle/time anchor does NOT change when panning only into
  // blank right-side time. Before this fix, all 100 moves were silently lost.
  for (let i = 1; i <= 12; i++) {
    const next = panChartViewport(rows, origin, i);
    assert.equal(next.count, origin.count);
    assert.equal(next.endTime, origin.endTime);
    scheduler.schedule(next);
  }
  assert.equal(frames.size, 1, "all future-only moves share one repaint frame");
  assert.equal(committed.length, 0);
  const frame = frames.values().next().value;
  frames.clear();
  frame();
  assert.deepEqual(committed, [{ count: 40, endTime: null, futureBars: 20 }],
    "right pan must preserve the exact futureBars delta, not drop it");
  scheduler.schedule({ count: 40, endTime: null, futureBars: 20 });
  assert.equal(frames.size, 0, "same future viewport is a no-op");
  scheduler.schedule({ count: 40, endTime: null, futureBars: 22 });
  assert.equal(frames.size, 1, "new futureBars alone must schedule another frame");
  scheduler.flush();
  assert.deepEqual(committed.at(-1), { count: 40, endTime: null, futureBars: 22 },
    "pointer-up flush must preserve futureBars before the next frame");
  scheduler.reset(committed.at(-1));
  const historical = panChartViewport(rows, committed.at(-1), -28);
  assert.equal(historical.futureBars, undefined);
  assert.ok(historical.endTime != null, "past the future buffer we return to real historical bars");
  scheduler.schedule(historical);
  scheduler.flush();
  assert.deepEqual(committed.at(-1), historical,
    "reverse swipe across zero future bars must restore historical scroll");
  assert.deepEqual(chartWindow(rows, historical).rows.at(-1).closeTime,
    historical.endTime);
  scheduler.reset({ count: 40, endTime: null, futureBars: 9 });
  scheduler.schedule({ count: 40, endTime: null, futureBars: 10 });
  scheduler.cancel();
  assert.equal(frames.size, 0);
  assert.equal(committed.length, 3, "cancelled mobile future swipe never writes a ghost viewport");
  scheduler.reset({ count: 40, endTime: null });
  scheduler.schedule({ count: 40, endTime: null, futureBars: 0 });
  assert.equal(frames.size, 0, "0 and absent future padding denote the same viewport");
});

test("mobile gesture cancellation prevents stale viewport resurrection and permits fresh gestures", () => {
  let id = 0;
  const frames = new Map();
  const committed = [];
  const scheduler = createChartGestureFrameScheduler({
    request: (callback) => {
      const key = ++id;
      frames.set(key, callback);
      return key;
    },
    cancel: (key) => frames.delete(key),
    commit: (viewport) => committed.push({ ...viewport }),
  });
  scheduler.reset({ count: 40, endTime: null });
  scheduler.schedule({ count: 26, endTime: 3_000 });
  const interrupted = frames.values().next().value;
  scheduler.cancel();
  assert.equal(frames.size, 0);
  interrupted(); // a callback already in-flight from a cancelled frame
  assert.equal(committed.length, 0, "cancelled callback has no valid pending target");
  scheduler.reset({ count: 40, endTime: null });
  scheduler.schedule({ count: 40, endTime: 4_000 });
  interrupted(); // stale callback fires after a new frame is queued
  assert.equal(committed.length, 0,
    "a cancelled frame must not prematurely commit a newer gesture");
  assert.equal(frames.size, 1, "new frame must remain independently scheduled");
  scheduler.flush();
  assert.deepEqual(committed, [{ count: 40, endTime: 4_000 }],
    "a new independent gesture still succeeds");
  scheduler.reset({ count: 30, endTime: 7_000 });
  scheduler.schedule({ count: 20, endTime: 8_000 });
  scheduler.reset({ count: 30, endTime: 7_000 });
  scheduler.flush();
  assert.deepEqual(committed, [{ count: 40, endTime: 4_000 }],
    "reset must discard a previous gesture's uncommitted viewport");
});

test("V13 scenario labels show usable numbers without changing precision evidence", () => {
  assert.equal(chartScenarioRailPrice(78_151.2), "78.15K");
  assert.equal(chartScenarioRailPrice(1_000), "1K");
  assert.equal(chartScenarioRailPrice(100), "100");
  assert.equal(chartScenarioRailPrice(210), "210");
  assert.equal(chartScenarioRailPrice(3_200), "3.2K");
  assert.equal(chartScenarioRailPrice(0.06931), "0.0693");
  assert.equal(chartScenarioRailPrice(0), "—");
  assert.equal(chartScenarioRailPrice(Number.NaN), "—");
  const start = 228, right = 282;
  const touch = chartScenarioHitBox(start, right, 146, 30, 280);
  assert.deepEqual(touch, { x: 229, y: 129, width: 52, height: 30 });
  assert.equal(chartScenarioHitBox(260, 282, 146, 30, 280), null,
    "too little future time must not create an unusable 20px touch target");
  assert.deepEqual(chartScenarioHitBox(start, right, 16, 30, 280), {
    x: 229, y: 31, width: 52, height: 30,
  }, "tap rectangle stays inside the actual price plot at its upper edge");
  assert.deepEqual(chartScenarioHitBox(start, right, 300, 30, 280), {
    x: 229, y: 249, width: 52, height: 30,
  }, "tap rectangle stays inside the plot at its lower edge");
  assert.equal(chartScenarioHitBox(Number.NaN, right, 146, 30, 280), null);
});
test("V13 conditional future scenario rail references only observed source-backed levels", () => {
  const c = context();
  const candidates = buildChartScenarios(c).filter((item) => item.state === "CONDITIONAL");
  assert.ok(candidates.length >= 2);
  const original = structuredClone(candidates);
  const selectedId = candidates[1].id;
  const rail = chartScenarioRailMarkers(candidates, selectedId, 20, 240, 9, () => 120);
  assert.equal(rail.length, 2, "both closely spaced observed conditions must fit");
  assert.equal(rail[0].id, selectedId, "selected condition wins label collision priority");
  for (const marker of rail) {
    const source = candidates.find((item) => item.id === marker.id);
    const evidence = c.objects.find((object) => object.id === marker.evidenceId);
    assert.ok(source && evidence);
    assert.equal(marker.trigger, source.trigger, "presentation must not change trigger prices");
    assert.equal(evidence.price, marker.trigger, "rendered condition must match canonical source");
    assert.ok(evidence.confirmedAt <= c.asOf);
    assert.ok(marker.y >= 20 && marker.y <= 240);
    assert.equal(marker.direction, source.direction);
  }
  assert.ok(Math.abs(rail[0].y - rail[1].y) >= 24,
    "scenario conditions must not obscure each other");
  assert.deepEqual(candidates, original,
    "render-only marker arrangement must not mutate frozen conditions");
  assert.deepEqual(
    chartScenarioRailMarkers([...candidates].reverse(), selectedId, 20, 240, 9, () => 120),
    rail, "scenario display must be deterministic under React list reordering");
});
test("V13 future scenario projection abstains on no space or unsupported evidence", () => {
  const c = context();
  const candidate = buildChartScenarios(c).find((item) => item.state === "CONDITIONAL");
  assert.ok(candidate);
  const render = (items, future = 8, project = () => 100) =>
    chartScenarioRailMarkers(items, candidate.id, 30, 180, future, project);
  assert.deepEqual(render([candidate], 0), [], "historical chart has no future scenario rail");
  assert.deepEqual(render([candidate], 8, () => -100), [],
    "offscreen conditions do not masquerade as nearby price lines");
  assert.deepEqual(render([{ ...candidate, source: "UNVERIFIED" }]), [],
    "unverified scenario records cannot become displayed observed levels");
  assert.deepEqual(render([{ ...candidate, trigger: Number.NaN }]), [],
    "invalid trigger cannot create a plotted level");
  assert.deepEqual(render([{ ...candidate, evidenceObjectId: null }]), [],
    "missing evidence never becomes a chart annotation");
  assert.deepEqual(render([{ ...candidate, confirmation: "UNAVAILABLE" }]), [],
    "unconfirmed hypothetical rules must not appear as two closes");
});
test("V13 future-space navigation reserves real empty time slots without inventing candles", () => {
  const rows = context().result.rows;
  const latest = rows.length - 1;
  const original = { count: 40, endTime: null, futureBars: 8 };
  assert.equal(chartFutureBars(original, rows), 8);
  assert.equal(chartWindow(rows, original).end, latest);
  assert.equal(chartWindow(rows, original).rows.length, 40);
  const right = panChartViewport(rows, original, 10);
  assert.deepEqual(right, { count: 40, endTime: null, futureBars: 18 });
  assert.equal(chartWindow(rows, right).end, latest,
    "forward movement adds empty slots, not nonexistent candles");
  const partlyBack = panChartViewport(rows, right, -6);
  assert.equal(partlyBack.futureBars, 12, "reverse drag first consumes future space");
  const history = panChartViewport(rows, partlyBack, -18);
  assert.equal(history.futureBars, undefined);
  assert.equal(chartWindow(rows, history).end, latest - 6,
    "historical pan resumes after empty future slots are consumed");
  assert.equal(chartFutureBars(history, rows), 0);
  const recovered = panChartViewport(rows, history, 20);
  assert.equal(chartWindow(rows, recovered).end, latest);
  assert.ok((recovered.futureBars ?? 0) > 0);
  const capped = panChartViewport(rows, original, 10000);
  assert.ok(capped.futureBars <= 24, "bounded empty time never destroys the observed chart");
  assert.equal(chartFutureBars({ ...original, futureBars: NaN }, rows), 0);
  assert.equal(chartFutureBars({ ...original, futureBars: Infinity }, rows), 0);
  assert.equal(chartFutureBars({ ...original, endTime: rows[155].closeTime }, rows), 0);
  assert.ok(chartWindow(rows, capped).rows.every((bar) => bar.closeTime <= rows[latest].closeTime));
});
test("V13 pinch with future-space preserves closed-candle anchor without projecting future OHLCV", () => {
  const rows = context().result.rows;
  const view = { count: 40, endTime: null, futureBars: 8 };
  const first = chartWindow(rows, view);
  const before = first.rows.map((bar) => bar.closeTime);
  const next = zoomChartViewportAt(rows, view, 0.7, 0.4, 0.55);
  assert.ok(next.count < view.count);
  assert.ok(chartWindow(rows, next).end <= rows.length - 1);
  assert.ok(chartWindow(rows, next).rows.every((bar) => bar.closeTime <= rows.at(-1).closeTime));
  assert.deepEqual(chartWindow(rows, view).rows.map((bar) => bar.closeTime), before);
  const nonsensical = zoomChartViewportAt(rows, view, Number.NaN, 0.5);
  assert.deepEqual(nonsensical, view);
});
test("a malformed conflicting closed-bar version invalidates the source in either order", () => {
  const original = bars.at(-2);
  const contradictory = { ...original, close: original.high + 100 };
  assert.deepEqual(closedAutoChartCandles([...bars, contradictory], "4h", capture), []);
  assert.deepEqual(closedAutoChartCandles([contradictory, ...bars], "4h", capture), []);
  assert.equal(closedAutoChartCandles([...bars, original], "4h", capture).length,
    closedAutoChartCandles(bars, "4h", capture).length);
});
function context(rows = bars, position = null) {
  const replay = buildChartReplayWindow(rows, position, capture);
  const result = analyzeAutoChart(replay.candles, "4h", replay.asOf);
  const structure = analyzeChartStructure(result),
    asOf = result.lastCloseTime + 1;
  return {
    symbol: "BTC",
    interval: "4h",
    asOf,
    result,
    structure,
    objects: buildChartIntelligence(result, structure, "BTC", "4h", asOf),
    replaying: position != null,
    selectedObjectId: null,
  };
}

test("captured exchange fixture has a source request, distinct unfinished bar and no invented price", () => {
  const c = context();
  assert.equal(raw[0].s, "BTC");
  assert.equal(raw[0].i, "4h");
  assert.equal(c.result.status, "READY");
  assert.equal(c.result.rows.at(-1).closeTime, raw.at(-2).T);
  assert.equal(c.result.latestPrice, +raw.at(-2).c);
});
test("canonical objects carry exact candle references, confirmation times and unique scoped IDs", () => {
  const c = context();
  assert.ok(c.objects.length > 8);
  assert.equal(new Set(c.objects.map((o) => o.id)).size, c.objects.length);
  for (const o of c.objects) {
    assert.ok(o.id.startsWith("BTC:4h:"));
    assert.ok(o.confirmedAt <= c.asOf);
    assert.ok(o.candleRefs.every((t) => t <= c.asOf));
    assert.ok(o.anchors.every((a) => a.confirmedAt <= c.asOf));
    assert.equal(o.algorithmVersion, "veto-chart-objects/10.1");
    assert.equal(o.source, "Hyperliquid/candleSnapshot");
  }
  const zone = c.objects.find((o) => o.kind.endsWith("zone"));
  const cluster = [...c.result.supports, ...c.result.resistances].find(
    (l) => l.kind + ":" + l.price === zone.legacyRef,
  );
  assert.deepEqual(
    zone.anchors.map((a) => a.time),
    cluster.anchors.map((a) => a.time),
  );
});
test("every historical object, scenario and assistant answer is invariant to future mutation", () => {
  const cut = 150,
    original = context(bars, cut);
  const altered = bars.map((b, i) =>
    i > cut ? { ...b, high: b.high * 20, low: b.low * 0.01, close: b.close * 2, volume: 1e12 } : b,
  );
  const next = context(altered, cut);
  assert.deepEqual(next.result, original.result);
  assert.deepEqual(next.objects, original.objects);
  assert.deepEqual(buildChartScenarios(next), buildChartScenarios(original));
  assert.deepEqual(
    askChartEvidence("Где BOS?", next, true),
    askChartEvidence("Где BOS?", original, true),
  );
});
test("BOS tolerance and prior swing labels cannot be rewritten by later high volatility", () => {
  const before = context(bars.slice(0, 200), 199);
  const altered = bars.map((b, i) =>
    i >= 200 ? { ...b, high: b.high * 20, low: b.low * 0.01 } : b,
  );
  const after = context(altered);
  for (const e of before.structure.events) {
    const same = after.structure.events.find((n) => n.time === e.time && n.kind === e.kind);
    if (same) assert.deepEqual(same, e);
  }
  for (const s of before.structure.swings) {
    const same = after.structure.swings.find((n) => n.time === s.time && n.kind === s.kind);
    if (same) assert.equal(same.label, s.label);
  }
  assert.ok(before.structure.events.length > 0);
});
test("replay before an event excludes it; confirmation bar includes it", () => {
  const live = context();
  const event = live.objects
    .filter((o) => o.kind === "structure_event")
    .sort((a, b) => b.confirmedAt - a.confirmedAt)[0];
  assert.ok(event);
  const index = bars.findIndex((b) => b.closeTime === event.confirmedAt);
  assert.ok(!context(bars, index - 1).objects.some((o) => o.id === event.id));
  assert.ok(context(bars, index).objects.some((o) => o.id === event.id));
});
test("Time Machine confirmation markers use only observed closed candles and correct object IDs", () => {
  const c = context();
  const closeTimes = c.result.rows.map((bar) => bar.closeTime);
  const markers = chartTimelineMarkers(c.objects, closeTimes, c.result.lastCloseTime);
  assert.ok(markers.length >= 1 && markers.length <= 8);
  assert.deepEqual(markers.map((marker) => marker.index),
    [...markers.map((marker) => marker.index)].sort((a, b) => a - b));
  for (const marker of markers) {
    const sourceObject = c.objects.find((object) => object.id === marker.id);
    assert.ok(sourceObject);
    assert.equal(sourceObject.kind, "structure_event");
    assert.equal(sourceObject.confirmedAt, marker.closeTime);
    assert.equal(closeTimes[marker.index], marker.closeTime);
    assert.ok(marker.index >= 59 && marker.percent >= 0 && marker.percent <= 100);
    assert.ok(marker.closeTime <= c.result.lastCloseTime);
    assert.equal(marker.state, sourceObject.state);
  }
  const first = markers[0];
  const earlier = closeTimes[first.index - 1];
  assert.ok(!chartTimelineMarkers(c.objects, closeTimes, earlier)
    .some((marker) => marker.id === first.id),
    "historical cursor cannot reveal later confirmations");
  assert.deepEqual(chartTimelineMarkers(c.objects, [...closeTimes].reverse(), c.result.lastCloseTime),
    [], "unsorted source cannot create misleading timeline marks");
  const future = {
    ...c.objects.find((object) => object.id === first.id),
    id: first.id + ":future-forged",
    confirmedAt: c.result.lastCloseTime + 1,
  };
  assert.ok(!chartTimelineMarkers([...c.objects, future], closeTimes, c.result.lastCloseTime)
    .some((marker) => marker.id === future.id),
    "future-dated objects must never appear as historical evidence");
});
test("Time Machine markers use only the frozen historical prefix", () => {
  const cut = 175;
  const original = context(bars, cut);
  const mutated = bars.map((bar, index) =>
    index > cut ? { ...bar, high: bar.high * 3, close: bar.close * 2 } : bar);
  const altered = context(mutated, cut);
  const current = original.result.rows.map((bar) => bar.closeTime);
  assert.deepEqual(
    chartTimelineMarkers(original.objects, current, original.result.lastCloseTime),
    chartTimelineMarkers(altered.objects, altered.result.rows.map((bar) => bar.closeTime),
      altered.result.lastCloseTime),
    "future candles cannot rewrite confirmation markers before the cursor");
});
test("Fibonacci uses two confirmed swings with three closed right-hand bars", () => {
  const c = context();
  assert.ok(c.result.swing);
  const o = c.objects.find((o) => o.kind === "fibonacci");
  assert.equal(o.anchors.length, 2);
  for (const a of o.anchors) assert.equal(a.confirmedAt, c.result.rows[a.index + 3].closeTime);
  const linear = bars
    .slice(0, 90)
    .map((b, i) => ({ ...b, open: 100 + i, close: 101 + i, high: 102 + i, low: 99 + i }));
  assert.equal(context(linear, 89).result.swing, null);
  assert.deepEqual(context(linear, 89).result.fibonacci, []);
});
test("Clean has no auto objects, Intelligence has at most four and Forensic keeps enabled evidence", () => {
  const c = context(),
    layers = ["levels", "trendlines", "structure", "fibonacci", "pivots"];
  assert.deepEqual(visibleChartObjects(c.objects, "clean", layers, null), []);
  assert.equal(visibleChartObjects(c.objects, "intelligence", layers, null).length, 4);
  assert.ok(visibleChartObjects(c.objects, "forensic", layers, null).length > 4);
  const fib = c.objects.find((o) => o.kind === "fibonacci");
  assert.ok(
    visibleChartObjects(c.objects, "intelligence", layers, fib.id).some((o) => o.id === fib.id),
  );
  assert.ok(
    !visibleChartObjects(
      c.objects,
      "intelligence",
      layers.filter((l) => l !== "fibonacci"),
      fib.id,
    ).some((o) => o.id === fib.id),
  );
  assert.ok(c.objects.every((o) => !("probability" in o) && !("confidence" in o)));
});
test("display ranking is deterministic and does not change when objects are merely selected", () => {
  const c = context();
  assert.deepEqual(c.objects, context().objects);
  const prior = c.objects.map((o) => o.priority);
  visibleChartObjects(c.objects, "intelligence", ["levels"], c.objects[0].id);
  assert.deepEqual(
    c.objects.map((o) => o.priority),
    prior,
  );
});
test("typed actions reject stale context, absent objects and arbitrary trading commands", () => {
  const c = context(),
    id = c.objects[0].id,
    key = chartContextKey(c);
  assert.equal(isCurrentChartAction({ type: "highlight", objectId: id, contextKey: key }, c), true);
  assert.equal(
    isCurrentChartAction({ type: "highlight", objectId: id, contextKey: "old" }, c),
    false,
  );
  assert.equal(
    isCurrentChartAction({ type: "highlight", objectId: "missing", contextKey: key }, c),
    false,
  );
  assert.equal(isCurrentChartAction({ type: "execute_trade", contextKey: key }, c), false);
  assert.equal(isCurrentChartAction({
    type: "execute_trade", layer: "levels", enabled: true, contextKey: key,
  }, c), false);
  assert.equal(
    isCurrentChartAction({ type: "layers", layer: "eval", enabled: true, contextKey: key }, c),
    false,
  );
});
test("Ask VETO uses selected object, exact evidence IDs and immutable snapshot metadata", () => {
  const c = context();
  c.selectedObjectId = c.objects.find((o) => o.kind === "trendline").id;
  const answer = askChartEvidence("Почему это построение?", c, true);
  assert.deepEqual(answer.evidenceIds, [c.selectedObjectId]);
  assert.equal(answer.action.objectId, c.selectedObjectId);
  for (const a of c.objects.find((o) => o.id === c.selectedObjectId).anchors)
    assert.ok(answer.evidence.some((line) => line.includes(new Date(a.time).toISOString())));
  assert.equal(answer.snapshot.symbol, "BTC");
  assert.match(answer.limitations, /LLM не подключена/);
});
test("unavailable timeframe comparison abstains instead of manufacturing a second market slice", () => {
  const c = context();
  assert.equal(runChartTool({ name: "compare_timeframes" }, c).status, "UNAVAILABLE");
  assert.match(askChartEvidence("Сравни таймфреймы", c, true).conclusion, /не загружен/);
});
test("stale/insufficient slices have no objects or actionable AI response", () => {
  for (const status of ["STALE", "INSUFFICIENT"]) {
    const c = context();
    c.result = { ...c.result, status };
    c.objects = buildChartIntelligence(c.result, c.structure, "BTC", "4h", c.asOf);
    assert.deepEqual(c.objects, []);
    assert.equal(askChartEvidence("Где BOS?", c, true).action, null);
    assert.deepEqual(
      buildChartScenarios(c).map((s) => s.state),
      ["ABSTAIN"],
    );
  }
});
test("scenario records distinguish conditional hypotheses, abstention and unverified outcomes", () => {
  const c = context(),
    scenarios = buildChartScenarios(c);
  assert.ok(scenarios.some((s) => s.category === "PRIMARY"));
  assert.ok(scenarios.some((s) => s.category === "UNCERTAIN"));
  for (const s of scenarios) {
    assert.equal(s.horizonBars, 12);
    assert.equal(s.historicalOutcome, null);
    assert.equal(s.source, "RECONSTRUCTED_CANDLE_SLICE");
    assert.ok(!("probability" in s));
    if (s.evidenceObjectId) assert.ok(c.objects.some((o) => o.id === s.evidenceObjectId));
    if (s.opposingEvidenceObjectId) {
      const opposite = c.objects.find((o) => o.id === s.opposingEvidenceObjectId);
      assert.ok(opposite, "opposing evidence must be a real object from this source slice");
      assert.equal(s.invalidation, opposite.price,
        "invalidation must exactly match the cited opposite zone");
      assert.equal(opposite.kind, s.direction === "ABOVE" ? "support_zone" : "resistance_zone");
      assert.ok(opposite.confirmedAt <= c.asOf);
    } else {
      assert.equal(s.invalidation, null, "never fabricate an uncited invalidation");
    }
    if (s.category === "UNCERTAIN") {
      assert.equal(s.evidenceObjectId, null);
      assert.equal(s.opposingEvidenceObjectId, null);
    }
  }
});
test("scenario evidence abstains without an opposite confirmed zone", () => {
  const c = context();
  const withoutSupport = { ...c, objects: c.objects.filter((o) => o.kind !== "support_zone") };
  const above = buildChartScenarios(withoutSupport).find((s) => s.direction === "ABOVE");
  assert.ok(above);
  assert.equal(above.invalidation, null);
  assert.equal(above.opposingEvidenceObjectId, null);
});
test("replay sorts and deduplicates observed bars before applying the cursor", () => {
  const ordered = buildChartReplayWindow(bars, 99, capture);
  const mixed = buildChartReplayWindow([...bars.toReversed(), bars[0]], 99, capture);
  assert.deepEqual(mixed, ordered);
});
test("replay rejects invalid cursor positions instead of exposing the last known future bar", () => {
  const observed = bars.slice(0, 3);
  const receipt = observed[2].closeTime + 1;
  const valid = buildChartReplayWindow(observed, 1, receipt);
  assert.equal(valid.cursor, 1);
  assert.deepEqual(valid.candles, observed.slice(0, 2));
  assert.equal(valid.asOf, observed[1].closeTime + 1);

  // An unavailable future cursor used to be silently clamped to the last
  // candle. That could turn an invalid historical request into a seemingly
  // valid analysis containing observations beyond the requested checkpoint.
  for (const position of [-1, observed.length, observed.length + 100, NaN,
    Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const rejected = buildChartReplayWindow(observed, position, receipt);
    assert.deepEqual(rejected.candles, [], `cursor ${position} must not expose candles`);
    assert.equal(rejected.cursor, -1);
    assert.equal(rejected.total, observed.length);
  }

  // Null is explicitly the full observed/live window, not a replay request.
  const live = buildChartReplayWindow(observed, null, receipt);
  assert.equal(live.candles.length, observed.length);
  assert.equal(live.cursor, observed.length - 1);
});
test("malformed candle duration cannot pass closed-candle validation", () => {
  const altered = bars.slice(0, 80).map((b) => ({ ...b, closeTime: b.openTime + 1 }));
  assert.equal(analyzeAutoChart(altered, "4h", capture).status, "INSUFFICIENT");
});
test("viewport zoom/pan preserves candle timestamps and clamps bounds without changing analysis", () => {
  const c = context(),
    before = structuredClone(c.objects);
  const view = { count: 60, endTime: null };
  const panned = panChartViewport(c.result.rows, view, -20);
  assert.equal(chartWindow(c.result.rows, panned).end, c.result.rows.length - 21);
  const zoomed = zoomChartViewport(c.result.rows, panned, 0.5);
  assert.equal(zoomed.count, 30);
  assert.equal(zoomed.endTime, panned.endTime);
  assert.equal(zoomChartViewport(c.result.rows, view, 0.00001).count, 20);
  assert.deepEqual(c.objects, before);
});
test("pinch zoom preserves the time anchor under moving fingers without future bars", () => {
  const rows = context().result.rows;
  const view = { count: 60, endTime: rows[175].closeTime };
  const original = chartWindow(rows, view);
  assert.equal(original.rows.length, 60);
  for (const origin of [0.2, 0.5, 0.8]) {
    const selected = Math.min(original.end,
      original.start + Math.floor(origin * original.rows.length));
    for (const factor of [0.5, 1, 1.4]) {
      const targetFraction = 0.65;
      const next = zoomChartViewportAt(rows, view, factor, origin, targetFraction);
      const scene = chartWindow(rows, next);
      const focusPosition = (selected - scene.start + 0.5) / scene.rows.length;
      assert.ok(Math.abs(focusPosition - targetFraction) <= 1.6 / scene.rows.length,
        "zoomed candle must stay near the pinch center, not jump to the right axis");
      assert.ok(scene.end <= rows.length - 1, "pinch cannot reveal unobserved candles");
      assert.ok(scene.rows.every((bar) => bar.closeTime <= rows[scene.end].closeTime));
    }
  }
  const moved = zoomChartViewportAt(rows, view, 1, 0.5, 0.75);
  assert.equal(moved.count, view.count, "two-finger translation must not zoom");
  assert.ok(chartWindow(rows, moved).end < original.end,
    "moving fingers right pans toward earlier observed candles");
  const nearLatest = zoomChartViewportAt(rows, { count: 40, endTime: null }, 0.5, 0.9);
  assert.ok(chartWindow(rows, nearLatest).end <= rows.length - 1);
  const bad = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const invalid of bad) {
    assert.deepEqual(zoomChartViewportAt(rows, view, invalid, 0.5), view);
    assert.deepEqual(zoomChartViewportAt(rows, view, 0.7, invalid), view);
    assert.deepEqual(zoomChartViewportAt(rows, view, 0.7, 0.5, invalid), view);
  }
  assert.deepEqual(zoomChartViewportAt([], view, 0.5, 0.5), view);
});

test("manual history is separated, undoable, editable, deletable and resets redo after a new edit", () => {
  const d = {
    id: "user-1",
    origin: "USER",
    symbol: "BTC",
    interval: "4h",
    kind: "horizontal",
    points: [{ time: bars[30].closeTime, price: 100 }],
  };
  let h = commitDrawingHistory(emptyDrawingHistory(), [d]);
  assert.equal(isManualChartDrawing(d), true);
  h = commitDrawingHistory(h, [{ ...d, points: [{ ...d.points[0], price: 102 }] }]);
  assert.equal(undoDrawingHistory(h).present[0].points[0].price, 100);
  assert.deepEqual(redoDrawingHistory(undoDrawingHistory(h)), h);
  h = commitDrawingHistory(undoDrawingHistory(h), []);
  assert.equal(h.future.length, 0);
  assert.deepEqual(h.present, []);
  assert.equal(isManualChartDrawing({ ...d, origin: "ALGORITHM" }), false);
  assert.equal(isManualChartDrawing({ ...d, points: [{ time: 1, price: NaN }] }), false);
});
test("a source correction at the same timestamp disables prior answer actions", () => {
  const c = context();
  const action = { type: "highlight", objectId: c.objects[0].id, contextKey: chartContextKey(c) };
  const changed = {
    ...c,
    result: {
      ...c.result,
      rows: c.result.rows.map((b, i) => (i === 100 ? { ...b, volume: b.volume + 1 } : b)),
    },
  };
  assert.notEqual(chartContextKey(changed), chartContextKey(c));
  assert.equal(isCurrentChartAction(action, changed), false);
});

test("manual A/B anchor edits snap to observed closed candles, preserve independent undo and reject invalid moves", () => {
  const original = {
    id: "edit-a-b", origin: "USER", symbol: "BTC", interval: "4h",
    kind: "trendline",
    points: [
      { time: bars[70].closeTime, price: bars[70].close },
      { time: bars[90].closeTime, price: bars[90].close },
    ],
  };
  const loaded = new Set(bars.map((bar) => bar.closeTime));
  const editedA = moveManualDrawingAnchor(
    original, 0, { time: bars[75].closeTime, price: bars[75].close }, loaded,
  );
  assert.ok(editedA);
  assert.deepEqual(editedA.points[0], { time: bars[75].closeTime, price: bars[75].close });
  assert.deepEqual(editedA.points[1], original.points[1], "B must not move when A is dragged");
  assert.deepEqual(original.points[0], { time: bars[70].closeTime, price: bars[70].close },
    "editing cannot mutate the original drawing history");
  const editedB = moveManualDrawingAnchor(
    editedA, 1, { time: bars[93].closeTime, price: bars[93].close }, loaded,
  );
  assert.ok(editedB);
  const state = commitDrawingHistory(
    commitDrawingHistory(emptyDrawingHistory(), [original]), [editedA],
  );
  assert.deepEqual(undoDrawingHistory(state).present[0], original,
    "one drag must be a single Undo step");
  assert.deepEqual(redoDrawingHistory(undoDrawingHistory(state)).present[0], editedA);
  for (const bad of [
    { time: bars[70].closeTime + 1, price: bars[75].close },
    { time: bars[90].closeTime, price: bars[75].close },
    { time: bars[75].closeTime, price: 0 },
    { time: bars[75].closeTime, price: Number.NaN },
    { time: Number.POSITIVE_INFINITY, price: 100 },
  ]) {
    assert.equal(moveManualDrawingAnchor(original, 0, bad, loaded), null);
  }
  assert.equal(moveManualDrawingAnchor(original, -1, original.points[0], loaded), null);
  assert.equal(moveManualDrawingAnchor(original, 5, original.points[0], loaded), null);
  assert.equal(moveManualDrawingAnchor(original, 0.5, original.points[0], loaded), null);
  assert.equal(moveManualDrawingAnchor(original, 0, original.points[0], new Set()), null,
    "a replay or missing-history cursor cannot manufacture a candle anchor");
  const horizontal = { ...original, kind: "horizontal", points: [original.points[0]] };
  const movedHorizontal = moveManualDrawingAnchor(horizontal, 0,
    { time: bars[99].closeTime, price: 123.45 }, loaded);
  assert.ok(movedHorizontal);
  assert.equal(movedHorizontal.points.length, 1);
});

test("manual drawings never appear as historical evidence merely because their anchors predate Replay", () => {
  const d = {
    id: "drawn-today-on-old-price",
    origin: "USER",
    symbol: "BTC",
    interval: "4h",
    kind: "horizontal",
    points: [{ time: bars[30].closeTime, price: 100 }],
  };
  // The drawing was created today; its anchor can be years in the past.
  assert.deepEqual(drawingsForChartSlice([d], true), []);
  assert.deepEqual(drawingsForChartSlice([d], false), [d]);
  assert.equal(isManualChartDrawing(d), true);
});

test("crosshair defaults to the last visible candle when panning into history", () => {
  const c = context();
  const window = chartWindow(c.result.rows, {
    count: 40,
    endTime: c.result.rows[100].closeTime,
  });
  const inspection = chartCandleInspection(c.result.rows, window.end, null);
  assert.equal(inspection.index, window.end);
  assert.equal(inspection.candle.closeTime, window.rows.at(-1).closeTime);
  assert.notEqual(inspection.candle.closeTime, c.result.rows.at(-1).closeTime);
  const hovered = chartCandleInspection(c.result.rows, window.end, window.start + 5);
  assert.equal(hovered.candle.closeTime, window.rows[5].closeTime);
});

test("RVOL20 uses only preceding bars and handles no baseline without Infinity", () => {
  const c = context();
  const inspected = 100;
  const baseline = c.result.rows.slice(inspected - 20, inspected)
    .reduce((sum, row) => sum + row.volume, 0) / 20;
  const value = chartCandleInspection(c.result.rows, 140, inspected);
  assert.ok(Math.abs(value.relativeVolume20 - c.result.rows[inspected].volume / baseline) < 1e-10);
  const changedFuture = c.result.rows.map((row, i) => i > inspected
    ? { ...row, volume: row.volume + 1e10 } : row);
  assert.deepEqual(chartCandleInspection(changedFuture, 140, inspected), value);

  const noVolume = Array.from({ length: 25 }, (_, i) => ({
    ...c.result.rows[0],
    closeTime: i + 1,
    volume: i === 20 ? 7 : 0,
  }));
  assert.equal(chartCandleInspection(noVolume, 24, 20).relativeVolume20, null);
  assert.equal(chartCandleInspection(noVolume, 24, 3).relativeVolume20, null);
  assert.deepEqual(chartCandleInspection([], 0, null),
    { candle: null, index: -1, relativeVolume20: null });
});

test("local present-day watches are not presented as historical Replay observations", () => {
  const watch = {
    id: "live-watch",
    symbol: "BTC",
    interval: "4h",
    createdAt: capture,
    anchorCloseTime: bars[50].closeTime,
    lastEvaluatedAt: bars[50].closeTime,
    confirmationBars: 2,
    levelKind: "support",
    threshold: 100,
    consecutiveCloses: 0,
    confirmingBars: [],
    status: "WATCHING",
    confirmedAt: null,
    source: "LOCAL_ONLY",
  };
  assert.deepEqual(scenarioWatchesForDisplay([watch], "BTC", "4h", false), [watch]);
  assert.deepEqual(scenarioWatchesForDisplay([watch], "ETH", "4h", false), []);
  assert.deepEqual(scenarioWatchesForDisplay([watch], "BTC", "4h", true), []);
});

test("contextual Intelligence shows distinct available evidence layers before duplicates", () => {
  const c = context();
  const level = c.objects.find((o) => o.kind === "support_zone" || o.kind === "resistance_zone");
  const trend = c.objects.find((o) => o.kind === "trendline");
  const event = c.objects.find((o) => o.kind === "structure_event");
  assert.ok(level && trend && event);
  const score = (object, id, value) => ({
    ...object, id, priority: { ...object.priority, score: value },
  });
  const pool = [
    score(level, "zone-a", 100),
    score(level, "zone-b", 99),
    score(level, "zone-c", 98),
    score(level, "zone-d", 97),
    score(trend, "trend", 40),
    score(event, "event", 30),
  ];
  const visible = visibleChartObjects(
    pool, "intelligence", ["levels", "trendlines", "structure"], null,
  );
  assert.equal(visible.length, 4);
  assert.ok(visible.some((o) => o.id === "trend"));
  assert.ok(visible.some((o) => o.id === "event"));
  assert.equal(visible[0].id, "zone-a");
  assert.deepEqual(
    visibleChartObjects(pool, "intelligence", ["levels"], "zone-d")
      .map((o) => o.id),
    ["zone-d", "zone-a", "zone-b", "zone-c"],
  );
  assert.deepEqual(visibleChartObjects(pool, "clean", ["levels"], null), []);
  assert.equal(visibleChartObjects(pool, "forensic", ["levels"], null).length, 4);
});

test("changing the selected evidence object retires prior Ask VETO actions", () => {
  const c = context();
  const [first, second] = c.objects.slice(0, 2);
  assert.ok(first && second && first.id !== second.id);
  c.selectedObjectId = first.id;
  const oldKey = chartContextKey(c);
  const action = { type: "highlight", objectId: first.id, contextKey: oldKey };
  assert.equal(isCurrentChartAction(action, c), true);
  c.selectedObjectId = second.id;
  assert.notEqual(chartContextKey(c), oldKey);
  assert.equal(isCurrentChartAction(action, c), false);
});

test("server tool boundary rejects unknown, hostile and unbounded LLM arguments", () => {
  assert.deepEqual(parseChartToolRequest({ name: "get_structure" }), { name: "get_structure" });
  assert.deepEqual(parseChartToolRequest({ name: "compare_states", barsBack: 24 }),
    { name: "compare_states", barsBack: 24 });
  assert.deepEqual(parseChartToolRequest({ name: "open_replay", time: bars[100].closeTime }),
    { name: "open_replay", time: bars[100].closeTime });
  for (const invalid of [
    null, [], "find_bos", { name: "execute_trade" },
    { name: "get_market_slice", unexpected: "secret" },
    { name: "get_object_evidence", objectId: "" },
    { name: "get_object_evidence", objectId: "x".repeat(201) },
    { name: "compare_states", barsBack: -10 },
    { name: "compare_states", barsBack: 1.5 },
    { name: "compare_states", barsBack: Infinity },
    { name: "compare_states", barsBack: 100000000 },
    { name: "open_replay", time: NaN },
    { name: "open_replay", time: "tomorrow" },
    { name: "set_layer", layer: "eval" },
    { name: "find_bos", url: "https://example.test" },
    { name: "highlight_object", objectId: "ok", code: "eval" },
  ]) {
    assert.equal(parseChartToolRequest(invalid), null);
  }
});

test("selected-object invalidation questions quote that object's own rule and anchor evidence", () => {
  const c = context();
  const line = c.objects.find((o) => o.kind === "trendline");
  assert.ok(line);
  c.selectedObjectId = line.id;
  const reply = askChartEvidence("Что может опровергнуть эту линию?", c, true);
  assert.equal(reply.tool, "get_object_evidence");
  assert.deepEqual(reply.evidenceIds, [line.id]);
  assert.ok(reply.evidence.some((message) => message.includes("закрытия")));
  assert.equal(reply.action.objectId, line.id);
});

test("direct tool execution validates runtime requests and absent replay timestamps", () => {
  const c = context();
  assert.deepEqual(runChartTool({ name: "get_market_slice", extra: "x" }, c),
    { status: "UNAVAILABLE", data: "INVALID_TOOL_REQUEST", evidenceIds: [] });
  assert.equal(runChartTool({ name: "compare_states", barsBack: 1e8 }, c).status, "UNAVAILABLE");
  assert.equal(runChartTool({ name: "open_replay", time: 123 }, c).status, "UNAVAILABLE");
  assert.equal(runChartTool({ name: "open_replay", time: c.result.rows[50].closeTime }, c).status, "OK");
});

test("scenario IDs and hypotheses remain unchanged when only chart selection changes", () => {
  const c = context();
  const snapshotKey = chartSliceKey(c);
  const scenarios = buildChartScenarios(c);
  const first = c.objects[0];
  assert.ok(first);
  c.selectedObjectId = first.id;
  assert.equal(chartSliceKey(c), snapshotKey);
  assert.notEqual(chartContextKey(c), snapshotKey);
  assert.deepEqual(buildChartScenarios(c), scenarios);
});

test("BOS tool and Ask VETO distinguish confirmed breaks from SHIFT? candidates", () => {
  const c = context();
  const candidates = c.objects.filter((o) => o.kind === "structure_event");
  const shift = candidates.find((o) => o.label.startsWith("SHIFT?"));
  const actual = candidates.filter((o) => o.label.startsWith("BOS_"));
  // Use a controlled same-slice registry to verify that a candidate cannot
  // be mislabelled as a confirmed structural break by the tool or assistant.
  assert.ok(shift || actual.length);
  const onlyShift = {
    ...c,
    objects: [shift ?? { ...actual[0], id: "shift-only", label: "SHIFT? UP" }],
    selectedObjectId: null,
  };
  const checked = runChartTool({ name: "find_bos" }, onlyShift);
  assert.equal(checked.status, "UNAVAILABLE");
  assert.deepEqual(checked.evidenceIds, []);
  const response = askChartEvidence("Где BOS?", onlyShift, true);
  assert.equal(response.tool, "find_bos");
  assert.equal(response.action, null);
  assert.match(response.conclusion, /нет подтверждённого BOS/i);
  const all = runChartTool({ name: "find_bos" }, c);
  assert.deepEqual(all.evidenceIds, actual.map((o) => o.id));
});

test("scenario evidence IDs include only zones actually used by conditions", () => {
  const c = context();
  const result = runChartTool({ name: "get_scenarios" }, c);
  assert.equal(result.status, "OK");
  const supported = result.data.map((s) => s.evidenceObjectId).filter(Boolean);
  assert.deepEqual(result.evidenceIds, [...new Set(supported)]);
});

test("manual drawing Undo/Redo is isolated by market and timeframe without losing legacy local storage", () => {
  const btc = {
    id: "btc-drawing",
    origin: "USER", symbol: "BTC", interval: "4h", kind: "horizontal",
    points: [{ time: bars[25].closeTime, price: 100 }],
  };
  const eth = {
    ...btc, id: "eth-drawing", symbol: "ETH",
  };
  const keyBTC = "BTC:4h";
  const keyETH = "ETH:4h";
  const restored = restoreDrawingHistories([btc, eth, { kind: "fake" }]);
  assert.deepEqual(restored[keyBTC].present, [btc]);
  assert.deepEqual(restored[keyETH].present, [eth]);
  const modified = updateMarketDrawingHistory(restored, keyBTC,
    (history) => commitDrawingHistory(history, []));
  assert.deepEqual(modified[keyETH].present, [eth]);
  const undone = updateMarketDrawingHistory(modified, keyBTC, undoDrawingHistory);
  assert.deepEqual(undone[keyBTC].present, [btc]);
  assert.deepEqual(undone[keyETH].present, [eth]);
  const redone = updateMarketDrawingHistory(undone, keyBTC, redoDrawingHistory);
  assert.deepEqual(redone[keyBTC].present, []);
  assert.deepEqual(redone[keyETH].present, [eth]);
  assert.deepEqual(flattenDrawingHistories(redone), [eth]);
  assert.equal(updateMarketDrawingHistory(restored, keyBTC, undoDrawingHistory), restored);
  assert.deepEqual(restoreDrawingHistories("not an array"), {});
});

test("contextual overlays treat support and resistance as different evidence families", () => {
  const c = context();
  const support = c.objects.find(o => o.kind === "support_zone");
  const resistance = c.objects.find(o => o.kind === "resistance_zone");
  const trend = c.objects.find(o => o.kind === "trendline");
  const structure = c.objects.find(o => o.kind === "structure_event");
  assert.ok(support && resistance && trend && structure);
  const pool = [
    { ...support, id: "support-1", priority: { ...support.priority, score: 100 } },
    { ...support, id: "support-2", priority: { ...support.priority, score: 99 } },
    { ...support, id: "support-3", priority: { ...support.priority, score: 98 } },
    { ...resistance, id: "resistance-1", priority: { ...resistance.priority, score: 20 } },
    { ...trend, id: "trend-1", priority: { ...trend.priority, score: 10 } },
    { ...structure, id: "bos-1", priority: { ...structure.priority, score: 9 } },
  ];
  assert.deepEqual(
    visibleChartObjects(pool, "intelligence",
      ["levels", "structure", "trendlines"], null).map(o => o.id),
    ["support-1", "resistance-1", "trend-1", "bos-1"],
  );
});

test("SHIFT? structure changes remain CANDIDATE rather than a confirmed trend reversal", () => {
  const c = context();
  const original = c.structure.events.at(-1);
  assert.ok(original);
  const candidateEvent = {
    ...original,
    kind: original.kind.endsWith("UP") ? "SHIFT_CANDIDATE_UP" : "SHIFT_CANDIDATE_DOWN",
  };
  const candidateObjects = buildChartIntelligence(
    c.result,
    { ...c.structure, events: [candidateEvent] },
    c.symbol, c.interval, c.asOf,
  );
  const event = candidateObjects.find(o => o.kind === "structure_event");
  assert.ok(event);
  assert.equal(event.state, "CANDIDATE");
  assert.match(event.label, /^SHIFT\?/);
  const answer = askChartEvidence("Что означает SHIFT?", {
    ...c, objects: [event], selectedObjectId: event.id,
  }, true);
  // Selected-object explanation, not an imaginary confirmed reversal.
  assert.equal(answer.tool, "get_object_evidence");
  assert.deepEqual(answer.evidenceIds, [event.id]);
  assert.match(answer.conclusion, /кандидат/i);
  assert.equal(answer.action.objectId, event.id);
  const withConfirmed = buildChartIntelligence(c.result, {
    ...c.structure,
    events: [{ ...original, kind: original.kind.endsWith("UP") ? "BOS_UP" : "BOS_DOWN" }],
  }, c.symbol, c.interval, c.asOf);
  assert.equal(withConfirmed.find(o => o.kind === "structure_event").state, "CONFIRMED");
});

test("drawing persistence does not silently discard other markets after 100 total lines", () => {
  const make = (symbol, index) => ({
    id: symbol + "-" + index,
    origin: "USER", symbol, interval: "4h", kind: "horizontal",
    points: [{ time: bars[25 + (index % 30)].closeTime, price: 100 + index }],
  });
  const all = [
    ...Array.from({ length: 60 }, (_, i) => make("BTC", i)),
    ...Array.from({ length: 60 }, (_, i) => make("ETH", i)),
  ];
  const restored = restoreDrawingHistories(all);
  assert.equal(restored["BTC:4h"].present.length, 60);
  assert.equal(restored["ETH:4h"].present.length, 60);
  const saved = flattenDrawingHistories(restored);
  assert.equal(saved.length, 120);
  const afterReload = restoreDrawingHistories(saved);
  assert.equal(afterReload["BTC:4h"].present.length, 60);
  assert.equal(afterReload["ETH:4h"].present.length, 60);
});

test("an early historical viewport never reveals candles later than its endTime", () => {
  const c = context();
  const rows = c.result.rows;
  const endTime = rows[4].closeTime;
  const view = { count: 40, endTime };
  const window = chartWindow(rows, view);
  assert.equal(window.end, 4);
  assert.equal(window.start, 0);
  assert.equal(window.rows.length, 5);
  assert.equal(window.rows.at(-1).closeTime, endTime);
  assert.ok(window.rows.every(row => row.closeTime <= endTime));

  const moved = panChartViewport(rows, view, 2);
  assert.equal(chartWindow(rows, moved).end, 6);
  const left = panChartViewport(rows, view, -999);
  assert.equal(chartWindow(rows, left).end, 0);
  const beforeAll = chartWindow(rows, { count: 40, endTime: rows[0].closeTime - 1 });
  assert.equal(beforeAll.end, -1);
  assert.deepEqual(beforeAll.rows, []);
  const recovered = panChartViewport(rows,
    { count: 40, endTime: rows[0].closeTime - 1 }, 2);
  assert.equal(chartWindow(rows, recovered).end, 1);
  const full = chartWindow(rows, { count: 40, endTime: null });
  assert.equal(full.rows.length, 40);
  assert.equal(full.end, rows.length - 1);
});

test("OHLCV inspection never leaks a candle outside the visible viewport", () => {
  const c = context();
  const rows = c.result.rows;
  const v = chartWindow(rows, { count: 30, endTime: rows[40].closeTime });
  assert.equal(chartCandleInspection(rows, -1, null).candle, null);
  assert.equal(chartCandleInspection(rows, v.end, rows.length - 1, v.start).index, v.end);
  assert.equal(chartCandleInspection(rows, v.end, 1, v.start).index, v.start);
  assert.equal(chartCandleInspection(rows, v.end, null, v.start).index, v.end);
  const normalized = chartWindow(rows, { count: 40, endTime: Number.NaN });
  assert.equal(normalized.end, rows.length - 1);
  assert.equal(normalized.rows.length, 40);
});

test("automatic constructions confirmed later cannot leak onto a panned earlier chart", () => {
  const c = context();
  const rows = c.result.rows;
  const early = rows[99].closeTime;
  const confirmed = [
    { id: "prior", confirmedAt: rows[80].closeTime },
    { id: "exact", confirmedAt: early },
    { id: "later", confirmedAt: rows[100].closeTime },
    { id: "invalid", confirmedAt: Number.POSITIVE_INFINITY },
  ];
  assert.deepEqual(chartEvidenceVisibleAt(confirmed, early).map(o => o.id),
    ["prior", "exact"]);
  assert.deepEqual(chartEvidenceVisibleAt(confirmed, null), []);
  assert.deepEqual(chartEvidenceVisibleAt(confirmed, Number.NaN), []);
  assert.deepEqual(chartEvidenceVisibleAt(confirmed, rows.at(-1).closeTime).map(o => o.id),
    ["prior", "exact", "later"]);
});

test("horizontal user levels survive rolling out of their anchor candle without falsifying trendlines", () => {
  const older = bars[12].closeTime;
  const recent = bars[198].closeTime;
  const levels = [
    { id: "old-level", origin: "USER", symbol: "BTC", interval: "4h",
      kind: "horizontal", points: [{ time: older, price: 81250 }] },
    { id: "old-trend", origin: "USER", symbol: "BTC", interval: "4h",
      kind: "trendline", points: [{ time: older, price: 80600 },
        { time: recent, price: 81400 }] },
    { id: "recent-trend", origin: "USER", symbol: "BTC", interval: "4h",
      kind: "trendline", points: [{ time: bars[180].closeTime, price: 81100 },
        { time: recent, price: 81400 }] },
  ];
  const loaded = new Set(bars.slice(100).map(bar => bar.closeTime));
  assert.deepEqual(renderableManualDrawings(levels, false, loaded).map(d => d.id),
    ["old-level", "recent-trend"]);
  assert.deepEqual(renderableManualDrawings(levels, true, loaded), []);
  assert.deepEqual(drawingsForChartSlice(levels, false), levels,
    "unavailable trendlines remain stored and exportable as user annotations");
  assert.deepEqual(renderableManualDrawings(levels, false, new Set()).map(d => d.id),
    ["old-level"]);
});

test("drawing storage rejects duplicate IDs and per-market overflow without silent truncation", () => {
  const make = (i, symbol = "BTC") => ({
    id: "user-" + i, origin: "USER", symbol, interval: "4h", kind: "horizontal",
    points: [{ time: bars[25].closeTime, price: 100 + i }],
  });
  const valid = [...Array.from({ length: 100 }, (_, i) => make(i)),
    ...Array.from({ length: 100 }, (_, i) => make(i, "ETH"))];
  assert.equal(isSupportedManualDrawingStore(valid), true);
  assert.equal(isSupportedManualDrawingStore([...valid, make(100)]), false,
    "one market cannot silently lose its 101st drawing");
  assert.equal(isSupportedManualDrawingStore([make(1), make(1)]), false);
  assert.equal(isSupportedManualDrawingStore([make(1), { ...make(2), kind: "bad" }]), false);
  assert.equal(isSupportedManualDrawingStore({ drawings: valid }), false);
  assert.deepEqual(restoreDrawingHistories(valid)["BTC:4h"].present.length, 100);
});

test("selected scenario is retired on same-timestamp OHLCV revisions but survives focus changes", () => {
  const c = context();
  const scenario = buildChartScenarios(c).find((s) => s.state === "CONDITIONAL");
  assert.ok(scenario);
  const picked = { id: scenario.id, contextKey: scenario.contextKey };
  assert.deepEqual(resolveChartScenarioSelection(c, picked), scenario);
  c.selectedObjectId = c.objects[0]?.id ?? null;
  assert.deepEqual(resolveChartScenarioSelection(c, picked), scenario,
    "changing selected evidence does not mutate the market snapshot");
  const alteredRows = c.result.rows.map((row, i) => i === c.result.rows.length - 1
    ? { ...row, volume: row.volume + 17 }
    : row);
  const revised = { ...c, result: { ...c.result, rows: alteredRows } };
  assert.equal(revised.result.lastCloseTime, c.result.lastCloseTime);
  assert.equal(resolveChartScenarioSelection(revised, picked), null,
    "a corrected candle invalidates selected scenarios at an unchanged closeTime");
  assert.equal(resolveChartScenarioSelection({ ...c, symbol: "ETH" }, picked), null);
  assert.equal(resolveChartScenarioSelection({ ...c, replaying: true }, picked), null);
  assert.equal(resolveChartScenarioSelection(c, null), null);
});

test("Market Memory rejects partial or forged local records without silent loss", () => {
  const capture = bars[170].closeTime + 30_000;
  const sample = {
    id: "BTC:4h:stored:1", symbol: "BTC", interval: "4h",
    lastClosedAt: bars[170].closeTime, capturedAt: capture,
    lastPrice: bars[170].close, note: "LOCAL_ONLY", direction: "UP",
    supports: [bars[168].low], resistances: [bars[170].high],
  };
  assert.equal(isChartMemoryObservation(sample), true);
  for (const symbol of ["DOGE", "HYPE", "@107", "PURR/USDC"]) {
    assert.equal(isChartMemoryObservation({ ...sample, symbol }), true,
      "Local archive accepts an exchange-identifier shaped market: " + symbol);
  }
  for (const symbol of ["BTC/USDT", "<script>", "../evil", "@x", "", "X".repeat(100)]) {
    assert.equal(isChartMemoryObservation({ ...sample, symbol }), false,
      "Unsupported or malformed exchange symbol is rejected: " + symbol);
  }
  assert.equal(isChartMemoryArchive([sample]), true);
  assert.equal(isChartMemoryArchive([]), true);
  assert.equal(isChartMemoryArchive([sample, { ...sample }]), false,
    "duplicate IDs must not get silently collapsed");
  assert.equal(isChartMemoryArchive(Array.from(
    { length: MAX_CHART_MEMORY_OBSERVATIONS + 1 },
    (_, i) => ({ ...sample, id: "snapshot-" + i }),
  )), false, "an overlength archive must not be silently truncated");
  assert.equal(isChartMemoryArchive({ saved: [sample] }), false);
  for (const invalid of [
    { ...sample, capturedAt: sample.lastClosedAt - 1 },
    { ...sample, lastPrice: Number.POSITIVE_INFINITY },
    { ...sample, lastPrice: -10 },
    { ...sample, direction: "BUY" },
    { ...sample, supports: [0] },
    { ...sample, resistances: ["fake"] },
    { ...sample, note: "SERVER_SIGNED" },
    { ...sample, id: "" },
    { ...sample, id: "x".repeat(251) },
    { ...sample, injected: "trade" },
    { ...sample, supports: Array(100).fill(1) },
  ]) {
    assert.equal(isChartMemoryArchive([invalid]), false);
  }
});

test("Scenario Watch fails closed on contradictory/invalid future candles, not false confirmations", () => {
  const anchor = bars[140];
  const threshold = anchor.close;
  const createdAt = anchor.closeTime + 1200;
  const makeWatch = (confirmationBars = 1) => createScenarioWatch({
    id: "watch-" + confirmationBars, symbol: "BTC", interval: "4h",
    // This regression tests contradictory FUTURE candles; the anchor
    // metadata must satisfy the domain's independent confirmed-pivot guard
    // so we do not accidentally test a rejected/forged level instead.
    level: {
      kind: "resistance", price: threshold, source: "confirmed_pivots",
      touches: 2, firstTime: bars[120].closeTime,
      lastTime: bars[137].closeTime,
    },
    confirmationBars, createdAt, anchorCloseTime: anchor.closeTime,
  });
  const confirmedClose = threshold * 1.02;
  const makeBar = (template, close = confirmedClose) => ({
    ...template, open: close, close, high: close * 1.001,
    low: close * 0.999, volume: 25, trades: 5,
  });
  const first = makeBar(bars[141]);
  const second = makeBar(bars[142]);
  const conflicting = { ...first, close: first.close - 0.01 };
  const watch = makeWatch();
  assert.ok(watch);
  assert.equal(advanceScenarioWatch(watch, [first]).status, "CONFIRMED");
  assert.equal(advanceScenarioWatch(watch, [first, { ...first }]).status, "CONFIRMED",
    "exact duplicate should not count twice");
  const contradicted = advanceScenarioWatch(watch, [first, conflicting]);
  assert.equal(contradicted.status, "DATA_GAP");
  assert.deepEqual(contradicted.confirmingBars, []);
  assert.equal(contradicted.confirmedAt, null);
  assert.equal(advanceScenarioWatch(watch, [{ ...first, high: Number.NaN }]).status, "DATA_GAP");
  assert.equal(advanceScenarioWatch(watch, [{ ...first, volume: -1 }]).status, "DATA_GAP");
  assert.equal(advanceScenarioWatch(watch, [second]).status, "DATA_GAP",
    "missing immediate next candle must not be treated as future confirmation");
  const two = makeWatch(2);
  assert.ok(two);
  assert.equal(advanceScenarioWatch(two, [first]).status, "WATCHING");
  const sequential = advanceScenarioWatch(two, [first, second]);
  assert.equal(sequential.status, "CONFIRMED");
  assert.deepEqual(sequential.confirmingBars, [first.closeTime, second.closeTime]);
  assert.equal(isScenarioWatchArchive([sequential]), true);
  assert.equal(auditConfirmedScenarioWatch(sequential, [first, second]), "STILL_MEETS_THRESHOLD");
  assert.equal(auditConfirmedScenarioWatch(sequential, [first]), "UNAVAILABLE");
  assert.equal(auditConfirmedScenarioWatch(sequential, [first, makeBar(bars[142], threshold * 0.98)]),
    "NO_LONGER_MEETS_THRESHOLD");
  assert.equal(auditConfirmedScenarioWatch(sequential, [first, second, { ...second }]), "UNAVAILABLE",
    "duplicate confirming close times cannot establish a unique evidence row");
  assert.equal(isScenarioWatchArchive([sequential, { ...sequential }]), false);
  assert.equal(isScenarioWatchArchive([sequential, { ...sequential, id: "other" }], 1), false);
});

test("corrupt saved viewport counts and bounds cannot fabricate OHLCV", () => {
  const rows = context().result.rows;
  for (const invalid of [Number.NaN, Infinity, -Infinity]) {
    const window = chartWindow(rows, { count: invalid, endTime: null });
    assert.equal(window.rows.length, 120);
    assert.equal(window.end, rows.length - 1);
  }
  const rendered = chartWindow(rows, { count: 30, endTime: rows[80].closeTime });
  const inspected = chartCandleInspection(rows, rendered.end, null, Number.NaN);
  assert.equal(inspected.index, rendered.end);
  assert.equal(inspected.candle.closeTime, rows[rendered.end].closeTime);
});

test("RVOL20 abstains on invalid predecessor or current volume instead of inventing a ratio", () => {
  const rows = context().result.rows;
  const idx = 35;
  assert.ok(chartCandleInspection(rows, idx, idx).relativeVolume20 !== null);
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
    const history = rows.map((row, index) => index === idx - 10
      ? { ...row, volume: bad } : row);
    assert.equal(chartCandleInspection(history, idx, idx).relativeVolume20, null);
    const current = rows.map((row, index) => index === idx
      ? { ...row, volume: bad } : row);
    assert.equal(chartCandleInspection(current, idx, idx).relativeVolume20, null);
  }
});

test("contradictory same-time provider candles cannot become market evidence", () => {
  const input = bars.slice(30, 110);
  const now = input.at(-1).closeTime + 1;
  const baseline = closedAutoChartCandles(input, "4h", now);
  assert.ok(baseline.length >= 60);
  const bar = input[20];
  assert.deepEqual(closedAutoChartCandles([...input, { ...bar }], "4h", now), baseline,
    "identical exchange duplicates never count twice");
  const altered = { ...bar, close: bar.close + 1,
    high: Math.max(bar.high, bar.close + 1) };
  assert.deepEqual(closedAutoChartCandles([...input, altered], "4h", now), [],
    "two valid but incompatible OHLCV versions in one response must abstain");
  assert.equal(analyzeAutoChart([...input, altered], "4h", now).status, "INSUFFICIENT");
});

test("on-canvas evidence selection never jumps the viewport; explicit inspector focus finds anchors", () => {
  const rows = context().result.rows;
  const current = { count: 40, endTime: rows[130].closeTime };
  const anchors = [rows[20].closeTime, rows[24].closeTime];
  assert.deepEqual(chartObjectFocusViewport(rows, current, anchors, false), current,
    "selecting a line in-place must preserve the visible chart");
  const focused = chartObjectFocusViewport(rows, current, anchors, true);
  const visible = chartWindow(rows, focused);
  assert.equal(visible.end, 29, "explicit focus adds context after the most recent anchor");
  assert.ok(visible.rows.some(row => row.closeTime === anchors[0]));
  assert.ok(visible.rows.some(row => row.closeTime === anchors[1]));
  assert.equal(chartObjectFocusViewport(rows, current, [123], true), current,
    "unavailable anchor time cannot teleport to an unrelated candle");
  assert.equal(chartObjectFocusViewport(rows, current, [], true), current);
  assert.equal(chartObjectFocusViewport([], current, anchors, true), current);
  const recent = chartObjectFocusViewport(rows, current,
    [rows.at(-2).closeTime, rows.at(-1).closeTime], true);
  assert.equal(recent.endTime, null, "latest explicit focus uses the normal live viewport");
});

test("explicit focus ignores stale analysis indices and reads close timestamps", () => {
  const rows = context().result.rows;
  const current = { count: 30, endTime: null };
  // Candles older than the provider's bounded history are not magically
  // reconstructed into the live chart, even when a stale object retains IDs.
  const trimmed = rows.slice(100);
  const missing = rows[20].closeTime;
  assert.deepEqual(chartObjectFocusViewport(trimmed, current,
    [missing, rows[125].closeTime], true), current);
  const focused = chartObjectFocusViewport(trimmed, current,
    [rows[115].closeTime, rows[140].closeTime], true);
  const visible = chartWindow(trimmed, focused);
  assert.ok(visible.rows.some(row => row.closeTime === rows[115].closeTime));
  assert.ok(visible.rows.some(row => row.closeTime === rows[140].closeTime));
  assert.ok(visible.rows.every(row => row.closeTime <= trimmed[visible.end].closeTime));
});

test("dense S/R chart labels are spaced without changing price evidence", () => {
  const candidates = [
    { id: "a", idealY: 104, selected: false, priority: 40 },
    { id: "selected", idealY: 102, selected: true, priority: 1 },
    { id: "b", idealY: 103, selected: false, priority: 30 },
    { id: "c", idealY: 107, selected: false, priority: 20 },
    { id: "bad", idealY: Number.NaN, selected: false, priority: 999 },
  ];
  const positioned = layoutChartPriceLabels(candidates, 30, 180, 20);
  assert.equal(positioned.length, 4);
  assert.equal(positioned[0].id, "selected");
  assert.equal(positioned[0].y, 102,
    "selected evidence gets its exact available ideal position before others");
  assert.equal(positioned[0].idealY, 102,
    "market value coordinates are never rewritten by label presentation");
  for (const label of positioned) {
    assert.ok(label.y >= 42 && label.y <= 170);
    for (const other of positioned.filter(o => o.id !== label.id))
      assert.ok(Math.abs(label.y - other.y) >= 20);
  }
  assert.deepEqual(layoutChartPriceLabels([...candidates].reverse(), 30, 180, 20),
    positioned, "display order is deterministic across rerenders");
  assert.deepEqual(layoutChartPriceLabels(candidates, Number.NaN, 180), []);
});

test("S/R label on the exact plot boundary stays visible and within screen bounds", () => {
  const rows = [
    { id: "top", idealY: 24, selected: true, priority: 1 },
    { id: "bottom", idealY: 181, selected: false, priority: 10 },
    { id: "outside", idealY: -1000, selected: false, priority: 500 },
  ];
  const placed = layoutChartPriceLabels(rows, 30, 180, 19);
  assert.deepEqual(placed.map(p => p.id), ["top", "bottom"]);
  assert.ok(placed[0].y >= 42 && placed[0].y <= 170);
  assert.ok(placed[1].y >= 42 && placed[1].y <= 170);
  assert.ok(Math.abs(placed[0].y - placed[1].y) >= 19);
});

test("shared Fibonacci and S/R labels never overlap while preserving the price source", () => {
  const source = [
    { id: "support", idealY: 96, selected: false, priority: 80 },
    { id: "fib:0.5", idealY: 97, selected: false, priority: -20 },
    { id: "resistance", idealY: 111, selected: false, priority: 70 },
    { id: "fib:0.618", idealY: 113, selected: false, priority: -22 },
  ];
  const before = structuredClone(source);
  const drawn = layoutChartPriceLabels(source, 30, 180, 20);
  assert.ok(drawn.length === 4);
  assert.deepEqual(source, before, "presentation must not mutate real price coordinates or salience");
  assert.equal(drawn[0].id, "support", "observed S/R labels outrank decorative Fibonacci tags");
  for (const item of drawn) {
    assert.ok(Number.isFinite(item.y));
    assert.equal(item.idealY, source.find((entry) => entry.id === item.id).idealY);
    for (const other of drawn.filter((entry) => entry.id !== item.id))
      assert.ok(Math.abs(item.y - other.y) >= 20, "mixed overlay badges must not overlap");
  }
  assert.deepEqual(
    layoutChartPriceLabels([...source].reverse(), 30, 180, 20), drawn,
    "overlay display is invariant to React draw order");
  const tiny = layoutChartPriceLabels(
    source.map((entry, index) => ({ ...entry, idealY: 48 + index * 3, selected: entry.id === "fib:0.5" })),
    30, 78, 20,
  );
  assert.equal(tiny[0].id, "fib:0.5",
    "an explicitly focused Fibonacci ratio wins when a small plot cannot fit all badges");
  assert.ok(tiny.length <= 2);
});
test("narrow charts keep the selected label, dropping lower-priority collisions", () => {
  const crowded = Array.from({ length: 30 }, (_, i) => ({
    id: "zone-" + i, idealY: 45 + i, selected: i === 27, priority: 30 - i,
  }));
  const plotted = layoutChartPriceLabels(crowded, 30, 85, 20);
  assert.equal(plotted[0].id, "zone-27");
  assert.ok(plotted.length <= 2, "only available vertical slots may be used");
  assert.ok(plotted.every(item => item.y >= 42 && item.y <= 75));
  assert.ok(plotted.every((item,i) => plotted.slice(i + 1).every(other =>
    Math.abs(item.y - other.y) >= 20
  )));
});

test("BOS/SHIFT badges avoid price labels and each other without moving actual events", () => {
  const plot = { x: 10, y: 30, width: 300, height: 220 };
  const reserved = [
    { x: 210, y: 78, width: 100, height: 18 },
    { x: 255, y: 99, width: 55, height: 17 },
  ];
  const labels = [
    { id: "observed-bos", x: 230, y: 73, width: 65, height: 22,
      selected: true, priority: 40 },
    { id: "candidate-shift", x: 225, y: 80, width: 78, height: 22,
      selected: false, priority: 80 },
  ];
  const placed = layoutChartStructureBadges(labels, reserved, plot);
  assert.equal(placed.length, 2, "two visible events must find free positions when space exists");
  assert.equal(placed[0].id, "observed-bos", "explicit selection outranks latest and salience");
  assert.deepEqual(
    layoutChartStructureBadges([...labels].reverse(), reserved, plot), placed,
    "render order must not move chart annotations");
  const boxes = placed.map((item) => {
    const src = labels.find((label) => label.id === item.id);
    assert.ok(item.shifted, "blocked ideal position should move only display badge");
    assert.ok(item.x >= plot.x && item.y >= plot.y);
    assert.ok(item.x + src.width <= plot.x + plot.width);
    assert.ok(item.y + src.height <= plot.y + plot.height);
    return { x: item.x, y: item.y, width: src.width, height: src.height };
  });
  const intersects = (a, b) =>
    a.x < b.x + b.width + 3 && a.x + a.width + 3 > b.x &&
    a.y < b.y + b.height + 3 && a.y + a.height + 3 > b.y;
  assert.equal(intersects(boxes[0], boxes[1]), false);
  assert.ok(boxes.every((box) => reserved.every((price) => !intersects(box, price))));
  assert.deepEqual(labels[0], {
    id: "observed-bos", x: 230, y: 73, width: 65, height: 22,
    selected: true, priority: 40,
  }, "original event annotation coordinates remain immutable");
  assert.deepEqual(
    layoutChartStructureBadges(labels, [plot], plot),
    [], "insufficient visual space hides only badges, never observed BOS geometry");
  assert.deepEqual(
    layoutChartStructureBadges(labels, reserved, { ...plot, width: Number.NaN }),
    [], "invalid layout dimensions must fail closed");
});

test("BOS chart geometry ties a real confirmed pivot to its observed event close", () => {
  const c = context();
  const o = c.objects.find((item) => item.kind === "structure_event" &&
    item.state === "CONFIRMED");
  assert.ok(o, "fixture should have an observed BOS event");
  const event = chartStructureBreakVisual(o, c.result.rows, 0, c.result.rows.length - 1);
  assert.ok(event, "observed event has two available exact candle timestamps");
  assert.equal(event.label.startsWith("BOS "), true);
  assert.equal(event.candidate, false);
  assert.equal(event.boundaryPrice, o.anchors[0].price);
  assert.equal(event.closePrice, o.anchors[1].price);
  assert.equal(c.result.rows[event.pivotIndex].closeTime, event.pivotTime);
  assert.equal(c.result.rows[event.eventIndex].closeTime, event.eventTime);
  assert.ok(event.pivotIndex < event.eventIndex);
  assert.equal(event.direction, o.label.endsWith("UP") ? "UP" : "DOWN");
  assert.match(chartObjectLabel(o, true), /BOS [↑↓] · закрытие за swing/);
  assert.match(chartObjectLabel(o, false), /BOS [↑↓] · close beyond swing/);
});

test("BOS/SHIFT chart depiction abstains before event or when anchors are missing", () => {
  const c = context();
  const o = c.objects.find((item) => item.kind === "structure_event");
  assert.ok(o);
  const original = structuredClone(o);
  const rows = c.result.rows;
  const when = rows.findIndex((row) => row.closeTime === o.confirmedAt);
  assert.ok(when > 1);
  assert.equal(chartStructureBreakVisual(o, rows, 0, when - 1), null,
    "no future event can appear in an earlier chart window");
  assert.equal(chartStructureBreakVisual(o, rows, when + 1, rows.length - 1), null,
    "offscreen historical event cannot become a floating right-edge marker");
  assert.equal(chartStructureBreakVisual(o, rows.slice(1 + o.anchors[0].index),
    0, rows.length - o.anchors[0].index - 2), null,
    "missing old pivot cannot create a fake bridge");
  assert.equal(chartStructureBreakVisual({ ...o, endTime: o.endTime + 1 },
    rows, 0, rows.length - 1), null);
  assert.equal(chartStructureBreakVisual({ ...o, anchors: [
    { ...o.anchors[0], price: Number.NaN }, o.anchors[1],
  ] }, rows, 0, rows.length - 1), null);
  assert.deepEqual(o, original, "visualization must not mutate analytical evidence");
});

test("SHIFT candidate stays distinct from confirmed BOS without changing engine labels", () => {
  const c = context();
  const confirmed = c.objects.find((o) => o.kind === "structure_event" &&
    o.state === "CONFIRMED");
  assert.ok(confirmed);
  const candidate = {
    ...confirmed,
    state: "CANDIDATE",
    label: confirmed.label.replace("BOS_", "SHIFT? "),
  };
  const visual = chartStructureBreakVisual(candidate, c.result.rows,
    0, c.result.rows.length - 1);
  assert.ok(visual);
  assert.equal(visual.candidate, true);
  assert.match(visual.label, /^SHIFT\? [↑↓]$/);
  assert.match(chartObjectLabel(candidate, true), /кандидат смены структуры/);
  assert.match(chartObjectLabel(candidate, false), /structure-shift candidate/);
  assert.equal(chartStructureBreakVisual({ ...candidate, state: "CONFIRMED" },
    c.result.rows, 0, c.result.rows.length - 1), null,
    "candidate event cannot be upgraded to confirmed by visualization");
  assert.ok(confirmed.label.startsWith("BOS_"),
    "machine event label is unchanged for provenance and tool routing");
});

test("event-study checkpoints replay before and at a BOS/SHIFT without future evidence", () => {
  const live = context();
  const object = live.objects.find(o => o.kind === "structure_event" &&
    buildChartEventStudy(o, live.result.rows) !== null);
  assert.ok(object);
  const study = buildChartEventStudy(object, live.result.rows);
  assert.ok(study);
  const prev = bars.findIndex(c => c.closeTime === study.beforeCloseTime);
  const at = bars.findIndex(c => c.closeTime === study.eventCloseTime);
  assert.equal(at, prev + 1);
  assert.equal(eventStudyPhase(study, study.beforeCloseTime), "BEFORE");
  assert.equal(eventStudyPhase(study, study.eventCloseTime), "AT");
  assert.equal(eventStudyPhase(study, null), "OTHER");
  const before = context(bars, prev);
  const after = context(bars, at);
  assert.equal(before.result.lastCloseTime, study.beforeCloseTime);
  assert.equal(after.result.lastCloseTime, study.eventCloseTime);
  assert.equal(before.objects.some(o => o.id === object.id), false);
  assert.equal(after.objects.some(o => o.id === object.id), true);
  assert.ok(before.result.rows.every(c => c.closeTime <= study.beforeCloseTime));
  assert.ok(after.result.rows.every(c => c.closeTime <= study.eventCloseTime));
});

test("event-study action rejects future phases, stale context, and unverified events", () => {
  const live = context();
  const o = live.objects.find(x => x.kind === "structure_event" &&
    buildChartEventStudy(x, live.result.rows));
  assert.ok(o);
  const key = chartContextKey(live);
  assert.equal(isCurrentChartAction({
    type: "event_study", objectId: o.id, phase: "before", contextKey: key,
  }, live), true);
  assert.equal(isCurrentChartAction({
    type: "event_study", objectId: o.id, phase: "at", contextKey: key,
  }, live), true);
  for (const action of [
    { type: "event_study", objectId: o.id, phase: "future", contextKey: key },
    { type: "event_study", objectId: o.id, phase: "before", contextKey: "stale" },
    { type: "event_study", objectId: "forged", phase: "at", contextKey: key },
  ]) assert.equal(isCurrentChartAction(action, live), false);
  assert.equal(buildChartEventStudy({ ...o, confirmedAt: o.confirmedAt + 1 },
    live.result.rows), null);
  assert.equal(buildChartEventStudy(o, live.result.rows.slice(0, 50)), null);
  assert.equal(buildChartEventStudy(o, live.result.rows.filter(
    c => c.closeTime !== o.anchors[0].time)), null);
});

test("future candles cannot rewrite an event-study checkpoint or its historical analysis", () => {
  const live = context();
  const event = live.objects.find(o => o.kind === "structure_event" &&
    buildChartEventStudy(o, live.result.rows));
  assert.ok(event);
  const study = buildChartEventStudy(event, live.result.rows);
  const cutoff = bars.findIndex(c => c.closeTime === study.eventCloseTime);
  assert.ok(cutoff >= 65);
  const tainted = bars.map((bar, index) => index > cutoff
    ? { ...bar, open: bar.open * 10, high: bar.high * 20,
      low: bar.low * 0.1, close: bar.close * 12, volume: bar.volume * 100 }
    : bar);
  const first = context(bars, cutoff);
  const second = context(tainted, cutoff);
  assert.deepEqual(first.result, second.result);
  assert.deepEqual(first.structure, second.structure);
  assert.deepEqual(first.objects, second.objects);
  assert.deepEqual(buildChartScenarios(first), buildChartScenarios(second));
});

test("event-study side-by-side comparison uses two independent closed prefixes", () => {
  const live = context();
  const selected = live.objects.find((object) =>
    object.kind === "structure_event" &&
    buildChartEventStudy(object, live.result.rows) !== null);
  assert.ok(selected);
  const study = buildChartEventStudy(selected, live.result.rows);
  assert.ok(study);
  const comparison = compareChartEventStudy(study, bars, capture, "BTC", "4h");
  assert.ok(comparison, "both checkpoints must validate against their own observed candles");
  assert.equal(comparison.retrospective, true);
  assert.equal(comparison.before.closeTime, study.beforeCloseTime);
  assert.equal(comparison.at.closeTime, study.eventCloseTime);
  assert.equal(comparison.at.barCount, comparison.before.barCount + 1);
  assert.equal(comparison.before.selectedEventObserved, false);
  assert.equal(comparison.at.selectedEventObserved, true);
  assert.equal(comparison.before.status, "READY");
  assert.equal(comparison.at.status, "READY");
  assert.ok(Number.isFinite(comparison.before.rsi14));
  assert.ok(Number.isFinite(comparison.at.rsi14));
  assert.ok(Number.isFinite(comparison.closeChange));
  assert.ok(Number.isFinite(comparison.closeChangePct));
  assert.ok(Number.isFinite(comparison.before.volume));
  assert.ok(Number.isFinite(comparison.at.volume));
  assert.ok(comparison.before.relativeVolume20 != null &&
    comparison.before.relativeVolume20 >= 0);
  assert.ok(comparison.at.relativeVolume20 != null &&
    comparison.at.relativeVolume20 >= 0);
  assert.ok(comparison.eventImpulsePreAtr != null &&
    Number.isFinite(comparison.eventImpulsePreAtr) &&
    comparison.eventImpulsePreAtr >= 0);
  assert.ok(Math.abs(comparison.eventImpulsePreAtr -
    Math.abs(comparison.closeChange) / comparison.before.atr14) < 1e-10,
    "event impulse is normalized ONLY by the ATR known before the event");
  assert.ok(Math.abs(comparison.closeChange -
    (comparison.at.lastClose - comparison.before.lastClose)) < 1e-8);
});

test("retrospective comparison does not change when only future candles change", () => {
  const live = context();
  const selected = live.objects.find((object) =>
    object.kind === "structure_event" &&
    buildChartEventStudy(object, live.result.rows) !== null);
  assert.ok(selected);
  const study = buildChartEventStudy(selected, live.result.rows);
  const original = compareChartEventStudy(study, bars, capture, "BTC", "4h");
  assert.ok(original);
  const cutoff = bars.findIndex((bar) => bar.closeTime === study.eventCloseTime);
  const changed = bars.map((bar, i) => i > cutoff
    ? { ...bar, high: bar.high * 25, low: bar.low * 0.01,
      close: bar.close * 3, volume: bar.volume + 300_000 }
    : bar);
  assert.deepEqual(compareChartEventStudy(study, changed, capture, "BTC", "4h"),
    original, "future candles cannot rewrite either historical comparison column");
});

test("event comparison fails closed if the selected event evidence is revised", () => {
  const live = context();
  const selected = live.objects.find((object) =>
    object.kind === "structure_event" &&
    buildChartEventStudy(object, live.result.rows) !== null);
  assert.ok(selected);
  const study = buildChartEventStudy(selected, live.result.rows);
  assert.ok(compareChartEventStudy(study, bars, capture, "BTC", "4h"));
  assert.equal(compareChartEventStudy(
    { ...study, eventPrice: study.eventPrice + 50_000 },
    bars, capture, "BTC", "4h",
  ), null, "mismatched selected event close cannot be presented as same evidence");
  assert.equal(compareChartEventStudy(
    { ...study, boundaryPrice: study.boundaryPrice + 50_000 },
    bars, capture, "BTC", "4h",
  ), null, "revised swing cannot be silently reused");
  assert.equal(compareChartEventStudy(study, bars, capture, "ETH", "4h"), null,
    "a BTC event identifier cannot be reused under another market");
  assert.equal(compareChartEventStudy(study, bars.filter((bar) =>
    bar.closeTime !== study.beforeCloseTime), capture, "BTC", "4h"), null);
  assert.equal(compareChartEventStudy(study, bars, Number.NaN, "BTC", "4h"), null);
});

test("recreated conditional triggers in comparison match exactly each historical prefix", () => {
  const live = context();
  const event = live.objects.find((o) =>
    o.kind === "structure_event" && buildChartEventStudy(o, live.result.rows));
  assert.ok(event);
  const study = buildChartEventStudy(event, live.result.rows);
  const comparison = compareChartEventStudy(study, bars, capture, "BTC", "4h");
  assert.ok(comparison);
  for (const [date, snapshot] of [
    [study.beforeCloseTime, comparison.before],
    [study.eventCloseTime, comparison.at],
  ]) {
    const pos = bars.findIndex((bar) => bar.closeTime === date);
    const reconstructed = context(bars, pos);
    const scenarios = buildChartScenarios(reconstructed)
      .filter((scenario) => scenario.state === "CONDITIONAL");
    const above = scenarios.find((scenario) => scenario.direction === "ABOVE")?.trigger ?? null;
    const below = scenarios.find((scenario) => scenario.direction === "BELOW")?.trigger ?? null;
    assert.equal(snapshot.conditionalUpTrigger, above);
    assert.equal(snapshot.conditionalDownTrigger, below);
    assert.equal(snapshot.direction, reconstructed.result.direction);
    assert.equal(snapshot.rsi14, reconstructed.result.rsi14);
    assert.equal(snapshot.atr14, reconstructed.result.atr14);
    assert.equal(snapshot.volume, reconstructed.result.rows.at(-1).volume);
    const recent = reconstructed.result.rows;
    const prior20 = recent.slice(-21, -1);
    assert.equal(prior20.length, 20);
    const baseline = prior20.reduce((sum, row) => sum + row.volume, 0) / 20;
    assert.ok(Math.abs(snapshot.relativeVolume20 -
      recent.at(-1).volume / baseline) < 1e-10,
      "participation must use only the preceding 20 candles, not future bars");
    assert.equal(snapshot.lastClose, reconstructed.result.latestPrice);
    assert.equal(snapshot.structureEventCount, reconstructed.structure.events.length);
  }
});

test("event-study rejects nonadjacent candles and absent pivot confirmation", () => {
  const live = context();
  const event = live.objects.find((item) => item.kind === "structure_event" &&
    buildChartEventStudy(item, live.result.rows));
  assert.ok(event);
  const study = buildChartEventStudy(event, live.result.rows);
  assert.ok(study);
  assert.equal(study.eventCloseTime - study.beforeCloseTime, 14_400_000,
    "4H event-study checkpoints must be one actual market interval apart");
  const droppedPrevious = live.result.rows.filter(
    (row) => row.closeTime !== study.beforeCloseTime);
  assert.equal(buildChartEventStudy(event, droppedPrevious), null,
    "nearest remaining entry is NOT a legitimate prior candle if a period is missing");
  const missingConfirmation = live.result.rows.filter(
    (row) => row.closeTime !== event.anchors[0].confirmedAt);
  assert.equal(buildChartEventStudy(event, missingConfirmation), null,
    "broken pivot needs an observed confirmation candle in loaded history");
  const missingBeforeRaw = bars.filter(
    (bar) => bar.closeTime !== study.beforeCloseTime);
  assert.equal(compareChartEventStudy(study, missingBeforeRaw, capture, "BTC", "4h"), null,
    "no retrospective price delta may span a missing event-adjacent candle");
  const forgedPrevious = {
    ...study,
    beforeCloseTime: live.result.rows[
      live.result.rows.findIndex((row) =>
        row.closeTime === study.beforeCloseTime) - 1
    ].closeTime,
  };
  assert.equal(compareChartEventStudy(forgedPrevious, bars, capture, "BTC", "4h"), null,
    "a forged previous checkpoint cannot be used as a single-event move");
});

test("retrospective comparisons abstain when raw source contains conflicting duplicates", () => {
  const live = context();
  const event = live.objects.find((item) =>
    item.kind === "structure_event" &&
    buildChartEventStudy(item, live.result.rows) !== null);
  assert.ok(event);
  const study = buildChartEventStudy(event, live.result.rows);
  assert.ok(study);
  const clean = compareChartEventStudy(study, bars, capture, "BTC", "4h");
  assert.ok(clean, "the verified exchange fixture must remain comparable");
  const i = bars.findIndex((bar) => bar.closeTime === study.eventCloseTime);
  assert.ok(i >= 65);
  const revision = { ...bars[i], close: bars[i].close * 1.02 };
  for (const input of [
    [...bars, revision],
    [revision, ...bars],
    [...bars.slice(0, i), revision, ...bars.slice(i)],
  ]) {
    assert.equal(compareChartEventStudy(study, input, capture, "BTC", "4h"), null,
      "two competing event prices cannot yield an apparently credible receipt");
  }
  assert.deepEqual(
    compareChartEventStudy(study, [...bars, { ...bars[i] }], capture, "BTC", "4h"),
    clean,
    "a byte-identical duplicated event candle is not a second source observation",
  );
});


test("candle A/B comparison reads two observed closed bars and computes signed measurements", () => {
  const a = {openTime:0,closeTime:10,open:100,high:110,low:90,close:100,volume:200,trades:3};
  const b = {openTime:11,closeTime:20,open:105,high:120,low:100,close:110,volume:300,trades:5};
  const c = {openTime:21,closeTime:30,open:109,high:111,low:102,close:105,volume:150,trades:4};
  const rows = [a,b,c];
  const comparison = compareObservedCandles(rows,10,30);
  assert.equal(comparison?.anchorTime,10);
  assert.equal(comparison?.targetTime,30);
  assert.equal(comparison?.barsBetween,2);
  assert.ok(Math.abs(comparison.closeChangePct-5) < 1e-12);
  assert.equal(comparison.volumeRatio,0.75);
  assert.equal(comparison.rangeRatio,0.45);
  assert.deepEqual(rows,[a,b,c],"comparison never mutates market data");
});

test("candle A/B comparison rejects absent, same, reversed or future-prefix anchors", () => {
  const a = {openTime:0,closeTime:10,open:100,high:110,low:90,close:100,volume:0,trades:1};
  const b = {openTime:11,closeTime:20,open:105,high:120,low:100,close:110,volume:300,trades:1};
  assert.equal(compareObservedCandles([a,b],10,10),null);
  assert.equal(compareObservedCandles([a,b],20,10),null);
  assert.equal(compareObservedCandles([a,b],10,30),null);
  assert.equal(compareObservedCandles([a],10,20),null,"Replay prefix excludes not-yet-observed B");
  assert.equal(compareObservedCandles([a,b],null,20),null);
  assert.equal(compareObservedCandles([a,b],Number.NaN,20),null);
  const result = compareObservedCandles([a,b],10,20);
  assert.equal(result?.volumeRatio,null,"zero-volume A cannot create an invented volume ratio");
  assert.equal(result?.closeChangePct,10);
  assert.equal(compareObservedCandles([a,{...b,close:Number.NaN}],10,20),null);
});

test("keyboard candle selection follows only actual visible closed bars", () => {
  const rows = [{closeTime:10},{closeTime:20},{closeTime:30},{closeTime:40},{closeTime:50}];
  assert.equal(stepObservedCandleTime(rows,1,3,null,-1),30);
  assert.equal(stepObservedCandleTime(rows,1,3,30,-1),20);
  assert.equal(stepObservedCandleTime(rows,1,3,30,1),40);
  assert.equal(stepObservedCandleTime(rows,1,3,40,1),40);
  assert.equal(stepObservedCandleTime(rows,1,3,20,-1),20);
  assert.equal(stepObservedCandleTime(rows,1,3,50,-1),30);
  assert.equal(stepObservedCandleTime(rows,1,3,30,0),null);
});

test("keyboard navigation rejects out-of-bounds and unavailable future replay bars", () => {
  const rows = [{closeTime:100},{closeTime:200}];
  assert.equal(stepObservedCandleTime(rows,0,2,null,-1),null);
  assert.equal(stepObservedCandleTime(rows,-1,1,null,-1),null);
  assert.equal(stepObservedCandleTime(rows,1,0,null,-1),null);
  assert.equal(stepObservedCandleTime([],0,0,null,1),null);
  assert.equal(stepObservedCandleTime(rows,0,1,100,1),200);
  assert.equal(stepObservedCandleTime(rows.slice(0,1),0,0,100,1),100);
  assert.equal(stepObservedCandleTime([{closeTime:Number.NaN}],0,0,null,-1),null);
});

test("command palette ranks exact and prefixed matches without arbitrary commands", () => {
  const commands = [
    {id:"a",group:"market",labelRu:"BTC / USD",labelEn:"BTC / USD",keywords:"bitcoin",featured:true},
    {id:"b",group:"research",labelRu:"Инспектор доказательств",labelEn:"Evidence Inspector",keywords:"proof"},
    {id:"c",group:"timeframe",labelRu:"Интервал 4H",labelEn:"Timeframe 4H",keywords:"4h",featured:true},
  ];
  assert.deepEqual(searchChartCommands(commands,"",true).map(c=>c.id),["a","c"]);
  assert.deepEqual(searchChartCommands(commands,"btc",true).map(c=>c.id),["a"]);
  assert.deepEqual(searchChartCommands(commands,"evidence",true).map(c=>c.id),["b"]);
  assert.deepEqual(searchChartCommands(commands,"инспектор",true).map(c=>c.id),["b"]);
  assert.deepEqual(searchChartCommands(commands,"4H",true).map(c=>c.id),["c"]);
  assert.deepEqual(searchChartCommands(commands,"random missing",true),[]);
  assert.deepEqual(searchChartCommands(commands,"",true,1).map(c=>c.id),["a"]);
  assert.deepEqual(searchChartCommands(commands,"",true,0),[]);
});
test("command search requires all tokens and keeps deterministic command order", () => {
  const commands = [
    {id:"a",group:"research",labelRu:"Доказательства рынка",labelEn:"Evidence market"},
    {id:"b",group:"research",labelRu:"Исследование рынка",labelEn:"Market research",keywords:"evidence proof"},
    {id:"c",group:"market",labelRu:"BTC",labelEn:"BTC",keywords:"bitcoin"},
  ];
  assert.deepEqual(searchChartCommands(commands,"market evidence",false).map(c=>c.id),["a","b"]);
  assert.deepEqual(searchChartCommands(commands,"BTC evidence",false),[]);
  assert.deepEqual(searchChartCommands(commands,"ＢＴＣ",false).map(c=>c.id),["c"]);
});

test("source receipt prioritizes historical replay and failures without claiming a live tick", () => {
  const base = {status:"READY",replaying:false,loading:false,failed:false,
    fetchedAt:1_700_000_000_000,lastCloseTime:1_699_999_900_000,now:1_700_000_060_000};
  const ready = buildChartSourceReceipt(base);
  assert.equal(ready.state,"ready");
  assert.equal(ready.provider,"Hyperliquid / candleSnapshot");
  assert.equal(ready.ageMs,60_000);
  assert.equal(buildChartSourceReceipt({...base,failed:true}).state,"error");
  assert.equal(buildChartSourceReceipt({...base,failed:true,replaying:true}).state,"replay");
  assert.equal(buildChartSourceReceipt({...base,loading:true}).state,"loading");
  assert.equal(buildChartSourceReceipt({...base,status:"STALE"}).state,"stale");
  assert.equal(buildChartSourceReceipt({...base,status:"INSUFFICIENT"}).state,"insufficient");
});
test("source receipt rejects missing/future/invalid fetch timestamps", () => {
  const base = {status:"READY",replaying:false,loading:false,failed:false,
    fetchedAt:0,lastCloseTime:Number.NaN,now:1_700_000_000_000};
  const missing = buildChartSourceReceipt(base);
  assert.equal(missing.fetchedAt,null);
  assert.equal(missing.lastCloseTime,null);
  assert.equal(missing.ageMs,null);
  assert.equal(buildChartSourceReceipt({...base,fetchedAt:1_700_000_000_001}).ageMs,null);
  assert.equal(buildChartSourceReceipt({...base,fetchedAt:Number.POSITIVE_INFINITY}).fetchedAt,null);
  assert.equal(chartReceiptUtc(null),null);
  assert.equal(chartReceiptUtc(Number.NaN),null);
  assert.equal(chartReceiptUtc(1_700_000_000_000),"2023-11-14 22:13:20 UTC");
  assert.equal(chartReceiptElapsed(null),null);
  assert.equal(chartReceiptElapsed(-1),null);
  assert.equal(chartReceiptElapsed(59_999),"59s");
  assert.equal(chartReceiptElapsed(60_000),"1m");
  assert.equal(chartReceiptElapsed(3_600_000),"1h");
  assert.equal(chartReceiptElapsed(86_400_000),"1d");
});

test("source receipt never calls an unprovable or future-timestamp snapshot verified", () => {
  const base = {
    status: "READY", replaying: false, loading: false, failed: false,
    fetchedAt: 1_700_000_000_000,
    lastCloseTime: 1_699_999_999_999,
    now: 1_700_000_000_500,
  };
  assert.equal(buildChartSourceReceipt(base).state, "ready");
  for (const patch of [
    { fetchedAt: 0 },
    { lastCloseTime: null },
    { lastCloseTime: Number.NaN },
    { fetchedAt: base.now + 1 },
    { lastCloseTime: base.fetchedAt + 1 },
    { now: Number.NaN },
  ]) {
    const receipt = buildChartSourceReceipt({ ...base, ...patch });
    assert.equal(receipt.state, "insufficient",
      "a missing, reversed or future source receipt must not claim verification");
  }
  assert.equal(buildChartSourceReceipt({ ...base, fetchedAt: 0, failed: true }).state, "error");
  assert.equal(buildChartSourceReceipt({ ...base, fetchedAt: 0, replaying: true }).state, "replay");
  assert.equal(buildChartSourceReceipt({ ...base, fetchedAt: 0, loading: true }).state, "loading");
});

test("source receipt expires after missed 60-second polling windows even when candle analysis is READY", () => {
  const fetchedAt = 1_700_000_000_000;
  const base = {
    status: "READY", replaying: false, loading: false, failed: false,
    fetchedAt, lastCloseTime: fetchedAt - 1,
    now: fetchedAt + MAX_CHART_SOURCE_AGE_MS,
  };
  assert.equal(MAX_CHART_SOURCE_AGE_MS, 180_000);
  assert.equal(isChartSourceFetchRecent(fetchedAt, base.now), true,
    "the exact three-minute boundary is still an observed receipt");
  assert.equal(buildChartSourceReceipt(base).state, "ready");
  const old = { ...base, now: base.now + 1 };
  assert.equal(isChartSourceFetchRecent(fetchedAt, old.now), false);
  assert.equal(buildChartSourceReceipt(old).state, "stale",
    "a missed polling pipeline must not keep the verified badge for hours");
  assert.equal(buildChartSourceReceipt({ ...old, failed: true }).state, "error");
  assert.equal(buildChartSourceReceipt({ ...old, loading: true }).state, "loading");
  assert.equal(buildChartSourceReceipt({ ...old, replaying: true }).state, "replay");
  assert.equal(buildChartSourceReceipt({ ...old, status: "INSUFFICIENT" }).state, "insufficient",
    "an old receipt cannot invent evidence when analysis was never ready");
  assert.equal(isChartSourceFetchRecent(fetchedAt, fetchedAt - 1), false,
    "a local clock reversal cannot prove freshness");
  assert.equal(isChartSourceFetchRecent(0, fetchedAt), false);
  assert.equal(isChartSourceFetchRecent(fetchedAt, Number.NaN), false);
});

test("expired source receipts suppress live analysis and cannot show a verified market badge", () => {
  const experience = fs.readFileSync(
    new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  const terminal = fs.readFileSync(
    new URL("../src/components/charts/veto-terminal-v18.tsx", import.meta.url), "utf8");
  assert.match(experience, /!isChartSourceFetchRecent\(current\.fetchedAt, clock\)/,
    "live analysis must expire when the source polling receipt ages out");
  assert.match(experience, /liveSourceUntrusted[\s\S]*?status: analysis\.rows\.length \? "STALE" : "INSUFFICIENT"/,
    "untrusted live candles must not produce READY intelligence");
  assert.match(terminal, /\}\s+as const\)\[receipt\.state\]/,
    "the visible verification label must use the receipt's actual verdict");
  assert.match(terminal, /stale: "STALE DATA"/);
});


test("chart polling must reject a late resolved response after the 15s abort deadline", () => {
  const experience = fs.readFileSync(
    new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  const start = experience.indexOf("  useEffect(() => {\n    let cancelled = false,");
  const end = experience.indexOf("  }, [key, symbol, interval, reload, binanceSelected, selectedIdentityReady, selectedBinanceCatalogStatus]);", start);
  assert.ok(start >= 0 && end > start, "the real chart polling effect must be found");
  const poll = experience.slice(start, end);
  assert.match(poll, /const requestController = new AbortController\(\)/,
    "each poll must own a request-local abort controller");
  assert.match(poll, /timeout = window\.setTimeout\(\(\) => \{[\s\S]*?requestController\.abort\(\);[\s\S]*?reject\(new Error\("CHART_SOURCE_TIMEOUT"\)\);[\s\S]*?\}, 15_000\)/,
    "the request-local deadline must abort and reject, even when transport ignores abort");
  assert.match(poll, /const rows = await Promise\.race\(\[/,
    "an ignored AbortSignal must not leave the poll busy forever");
  assert.match(poll, /fetchCandles\(symbol, interval, 240, requestController\.signal\),[\s\S]*?deadline,/,
    "the deadline must race the matching exchange request");
  assert.match(poll, /fetchCandles\(symbol, interval, 240, requestController\.signal\)/,
    "the exchange request must receive the matching abort signal");
  assert.match(poll, /if \(requestController\.signal\.aborted\) throw new Error\("CHART_SOURCE_TIMEOUT"\)/,
    "a transport that resolves after abort must not publish a fresh verified receipt");
  assert.match(poll, /catch \{[\s\S]*?failed: true/,
    "late aborted responses must follow the failed-source state");
});
