import test from "node:test";
import assert from "node:assert/strict";
import { analyzeAutoChart } from "../src/domain/auto-chart-analysis.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import {
  buildChartObjects,
  visibleChartObjects,
  buildChartScenarios,
  drawingHistory,
  parseManualObjects,
} from "../src/domain/veto-charts-workspace.ts";
import {
  parseChartToolCall,
  runChartTool,
  validChartAction,
  answerWorkspaceQuestion,
} from "../src/domain/veto-charts-tools.ts";
const span = 14_400_000,
  base = 1_780_000_000_000;
const bars = (n = 180) =>
  Array.from({ length: n }, (_, i) => {
    const p = 100 + i * 0.22 + Math.sin(i * 0.42) * 7;
    return {
      openTime: base + i * span,
      closeTime: base + (i + 1) * span - 1,
      open: p - 0.4,
      high: p + 1.5,
      low: p - 1.5,
      close: p + 0.3,
      volume: 200 + i,
      trades: 20,
    };
  });
function context(raw = bars(), asOf = raw.at(-1).closeTime + 1) {
  const result = analyzeAutoChart(raw, "4h", asOf),
    structure = analyzeChartStructure(result),
    objects = buildChartObjects("BTC", "4h", result, structure);
  return {
    key: `BTC:4h:${result.lastCloseTime}`,
    asset: "BTC",
    interval: "4h",
    asOf: result.lastCloseTime,
    status: result.status,
    replaying: false,
    result,
    structure,
    objects,
    selectedId: null,
  };
}
test("all object anchors and confirmation evidence reference actual closed source bars", () => {
  const c = context();
  assert.ok(c.objects.length > 6);
  for (const o of c.objects) {
    assert.ok(o.confirmedAt <= c.asOf);
    assert.equal(o.source, "Hyperliquid closed OHLCV");
    assert.ok(o.evidence.length);
    assert.ok(
      o.evidence.every(
        (e) =>
          c.result.rows.some(
            (b) => b.openTime === e.candleOpenTime && b.closeTime === e.candleCloseTime,
          ) && e.candleCloseTime <= c.asOf,
      ),
    );
    assert.ok(!("probability" in o));
  }
});
test("display selection is deterministic, capped at four and separate from clean/manual layer", () => {
  const c = context();
  const layers = ["levels", "trendlines", "structure", "pivots", "fibonacci"];
  assert.deepEqual(visibleChartObjects(c.objects, "clean", layers, null), []);
  const a = visibleChartObjects(c.objects, "intelligence", layers, null);
  assert.equal(a.length, 4);
  assert.deepEqual(a, visibleChartObjects(c.objects, "intelligence", layers, null));
  const last = c.objects.at(-1);
  const selected = visibleChartObjects(c.objects, "intelligence", layers, last.id);
  assert.equal(selected.length, 4);
  assert.equal(selected[0].id, last.id);
  assert.ok(
    !visibleChartObjects(c.objects, "forensic", ["levels"], null).some((o) => o.layer !== "levels"),
  );
});
test("Fibonacci never uses an unconfirmed extreme and has explicit confirmation delay", () => {
  const rows = bars();
  rows.at(-1).high = 9000;
  const c = context(rows);
  const fib = c.objects.find((o) => o.type === "FIBONACCI");
  assert.ok(fib);
  assert.ok(fib.anchors.every((a) => a.price < 9000));
  assert.ok(
    fib.evidence.filter((e) => e.role === "CONFIRMATION").every((e) => e.candleCloseTime <= c.asOf),
  );
});
test("all replay object geometry, scenarios and assistant evidence are invariant to future mutation", () => {
  const raw = bars(),
    cutoff = raw[110].closeTime + 1;
  const before = context(raw, cutoff);
  const modified = raw.map((b, i) =>
    i > 110 ? { ...b, open: 8000, close: 9000, high: 10000, low: 7000 } : b,
  );
  const after = context(modified, cutoff);
  assert.deepEqual(after.objects, before.objects);
  assert.deepEqual(buildChartScenarios(after), buildChartScenarios(before));
  assert.deepEqual(
    answerWorkspaceQuestion("Почему эта трендовая?", after, true),
    answerWorkspaceQuestion("Почему эта трендовая?", before, true),
  );
});
test("later volatility does not rewrite historical BOS timestamps or prior swing labels", () => {
  const raw = bars(150);
  const early = context(raw.slice(0, 110));
  const shock = raw.map((b, i) =>
    i >= 110 ? { ...b, high: b.high + 1000, low: Math.max(1, b.low - 90) } : b,
  );
  const later = context(shock);
  const events = later.structure.events.filter((e) => e.time <= early.asOf);
  const expected = early.structure.events.filter((e) =>
    events.some((x) => x.time === e.time && x.kind === e.kind),
  );
  assert.deepEqual(events, expected);
  assert.ok(events.length > 0);
});
test("stable object identities use market/time anchors rather than rolling candle indices", () => {
  const c = context();
  assert.ok(c.objects.every((o) => o.id.startsWith("BTC:4h:")));
  const line = c.objects.find((o) => o.type === "TRENDLINE");
  assert.ok(line);
  assert.ok(line.id.includes(String(line.anchors[0].time)));
});
test("stale, failed and insufficient contexts abstain from scenarios, tools and assistant actions", () => {
  for (const status of ["STALE", "INSUFFICIENT", "SOURCE_ERROR"]) {
    const c = { ...context(), status };
    assert.equal(buildChartScenarios(c)[0].category, "UNCERTAIN");
    assert.equal(buildChartScenarios(c)[0].lifecycle, "ABSTAIN");
    assert.equal(runChartTool({ name: "market_snapshot" }, c).action, null);
    assert.equal(answerWorkspaceQuestion("support", c, true).action, null);
    assert.equal(answerWorkspaceQuestion("support", c, true).evidence.length, 0);
  }
});
test("scenario model exposes conditional lifecycle, review horizon and no invented historical result", () => {
  const c = context();
  const s = buildChartScenarios(c);
  assert.equal(s.length, 3);
  for (const item of s) {
    assert.equal(item.confirmationCloses, 2);
    assert.equal(item.horizonBars, 12);
    assert.equal(item.historicalOutcome, null);
    assert.equal(item.source, "RECONSTRUCTED_CLOSED_OHLCV");
    assert.ok(!("probability" in item));
    if (item.objectId) assert.ok(c.objects.some((o) => o.id === item.objectId));
  }
});
test("tool runtime rejects code/trading calls, unknown fields and malformed inputs", () => {
  for (const item of [
    { name: "execute_code", code: "alert(1)" },
    { name: "place_order", size: 1 },
    { name: "market_snapshot", code: "bad" },
    { name: "set_layers", layers: ["liquidations"] },
    { name: "open_replay", closeTime: NaN },
    { name: "compare_history", barsBack: "12" },
  ])
    assert.equal(parseChartToolCall(item), null);
  assert.deepEqual(parseChartToolCall({ name: "object_evidence", objectId: "x" }), {
    name: "object_evidence",
    objectId: "x",
  });
});
test("typed UI actions refuse obsolete context, unavailable objects and future replay", () => {
  const c = context(),
    object = c.objects[0];
  const action = { type: "HIGHLIGHT_OBJECT", contextKey: c.key, objectId: object.id };
  assert.equal(validChartAction(action, c), true);
  assert.equal(validChartAction({ ...action, contextKey: "old" }, c), false);
  assert.equal(validChartAction({ ...action, objectId: "missing" }, c), false);
  assert.equal(
    validChartAction({ type: "OPEN_REPLAY", contextKey: c.key, closeTime: c.asOf + span }, c),
    false,
  );
});
test("selected-object assistant explains that exact registry object with evidence links", () => {
  const c = context(),
    o = c.objects.find((o) => o.type === "TRENDLINE");
  c.selectedId = o.id;
  const a = answerWorkspaceQuestion("Почему эта линия?", c, true);
  assert.deepEqual(a.objectIds, [o.id]);
  assert.equal(a.action.objectId, o.id);
  assert.ok(
    a.evidence.some((e) =>
      e.includes(String(o.anchors[0].price.toLocaleString("en-US", { maximumFractionDigits: 4 }))),
    ),
  );
  assert.ok(a.limits.includes("LLM не подключена"));
});
test("history comparison tools reconstruct the earlier prefix and cross-timeframe comparison abstains", () => {
  const c = context();
  assert.equal(runChartTool({ name: "compare_history", barsBack: 24 }, c).data.status, "READY");
  assert.equal(
    runChartTool({ name: "compare_timeframes", interval: "1d" }, c).data.available,
    false,
  );
});
test("manual objects validate independently and undo/redo preserve edit/delete history", () => {
  const d = {
    id: "mine",
    asset: "BTC",
    interval: "4h",
    type: "horizontal",
    anchors: [{ time: base, price: 100 }],
    origin: "USER",
  };
  const start = { past: [], present: [], future: [] };
  const one = drawingHistory(start, { type: "SET", objects: [d] });
  const edit = drawingHistory(one, {
    type: "SET",
    objects: [{ ...d, anchors: [{ time: base, price: 120 }] }],
  });
  const deleted = drawingHistory(edit, { type: "SET", objects: [] });
  assert.deepEqual(drawingHistory(deleted, { type: "UNDO" }).present, edit.present);
  assert.deepEqual(
    drawingHistory(drawingHistory(edit, { type: "UNDO" }), { type: "REDO" }).present,
    edit.present,
  );
  assert.equal(
    parseManualObjects(
      [d, { ...d, origin: "ALGORITHM" }, { ...d, anchors: [{ time: 0, price: NaN }] }],
      "BTC",
      "4h",
    ).length,
    1,
  );
  assert.deepEqual(parseManualObjects([d], "ETH", "4h"), []);
});

test("wrong-duration bars are rejected rather than treated as the requested timeframe", () => {
  const raw = bars();
  const modified = raw.map((c) => ({ ...c, closeTime: c.openTime + 60_000 }));
  assert.equal(analyzeAutoChart(modified, "4h", raw.at(-1).closeTime + 1).rows.length, 0);
});
