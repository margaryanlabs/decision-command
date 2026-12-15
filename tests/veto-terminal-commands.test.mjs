import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chartCommand } from "../src/domain/veto-chart-command.ts";
import {
  archiveContext,
  closedSeries,
  confirmedObjects,
} from "../src/domain/veto-chart-evidence.ts";
import { btcReplayArchive } from "../src/domain/veto-btc-history.ts";
import { calculateChartStudy } from "../src/domain/chart-studies.ts";
const source = "Hyperliquid/candleSnapshot";
const rows = btcReplayArchive().rows.slice(0, -2);
const context = archiveContext(rows);
test("BTC perpetual replay matches source bytes and EMA seed through cutoff", () => {
  const fixture = JSON.parse(
    readFileSync(new URL("fixtures/charts-hyperliquid-btc-4h.json", import.meta.url)),
  );
  assert.equal(rows.length, 207);
  assert.deepEqual(
    rows,
    fixture
      .slice(0, 207)
      .map((b) => ({
        openTime: b.t,
        closeTime: b.T,
        open: +b.o,
        high: +b.h,
        low: +b.l,
        close: +b.c,
        volume: +b.v,
        trades: b.n,
      })),
  );
  const values = calculateChartStudy(rows, 14400000, { id: "ema", period: 200 })[0];
  assert.equal(values[198], null);
  let ema = rows.slice(0, 200).reduce((sum, b) => sum + b.close, 0) / 200;
  for (let i = 200; i < 207; i++) ema += ((rows[i].close - ema) * 2) / 201;
  assert.ok(Math.abs(ema - values.at(-1)) < 1e-8);
  for (const bad of [
    rows.slice(1).reverse(),
    [rows[0], ...rows],
    rows.filter((_, i) => i !== 2),
    [...rows.slice(0, -1), { ...rows.at(-1), low: 1e9 }],
  ]) {
    assert.equal(closedSeries(bad, 14400000, context.asOf), false);
  }
});
test("explicit EN/RU commands only", () => {
  for (const [kind, phrases] of Object.entries({
    highlight_support: [
      "Покажи мне зону поддержки непосредственно на графике",
      "Покажи мне ближайшую зону поддержки",
      "Could you please highlight the nearest support zone on my chart?",
      "Show support zones",
    ],
    highlight_resistance: [
      "Теперь сопротивление",
      "Покажи сопротивление",
      "Show resistance levels",
    ],
    draw_trendline: ["Draw a trendline", "Нарисуй трендовую линию"],
    draw_fibonacci: ["Нанеси Fibonacci", "Show Fibonacci"],
    add_indicator: ["Добавь EMA 200", "Add EMA 200", "Покажи RSI"],
    set_timeframe: ["Переключи на 8H", "Switch to 8h"],
    set_chart_layout: ["Открой второй график ETH", "Open Ethereum alongside Bitcoin"],
    hide_ai_objects: ["Убери свои рисунки", "Hide AI drawings"],
  }))
    for (const q of phrases) assert.equal(chartCommand(q)?.kind, kind, q);
  for (const q of [
    "Покажи поддержку и купи BTC",
    "Draw support at 2000",
    "if it breaks, show support",
    "show support; alert(1)",
    "Add EMA 999",
    "switch to 1M monthly",
    "покажи вероятность",
    "hide all drawings",
  ])
    assert.equal(chartCommand(q), null, q);
});
test("exact S/R bands, confirmed lines and swings require matching candle witnesses", () => {
  for (const kind of [
    "highlight_support",
    "highlight_resistance",
    "draw_fibonacci",
    "draw_trendline",
  ]) {
    const first = confirmedObjects(context, source, kind)[0];
    assert.ok(first, kind);
    assert.ok(first.anchors.every((a) => a.confirmedAt < context.asOf));
    for (const bad of [
      { source: "Binance/klines" },
      { confirmedAt: context.asOf },
      { evidenceRefs: [] },
      { anchors: first.anchors.map((a) => ({ ...a, price: 1 })) },
    ]) {
      assert.deepEqual(
        confirmedObjects({ ...context, objects: [{ ...first, ...bad }] }, source, kind),
        [],
      );
    }
  }
  assert.deepEqual(confirmedObjects(context, source, "highlight_support")[0].band, [80766, 81171]);
});
import {
  acceptChartAction,
  proposeChartAction,
  updatedStudies,
} from "../src/domain/veto-chart-action.ts";
const current = {
  chart: context,
  source,
  scope: "account/1",
  pane: 0,
  studies: [],
  range: null,
  point: null,
  venue: "hyperliquid",
};
test("recompute on current chart, reject pane/account/source/cutoff changes and untrusted coordinates", () => {
  const q = "Покажи мне зону поддержки непосредственно на графике";
  const plan = proposeChartAction(q, current);
  assert.ok(plan?.evidence.length >= 3);
  assert.deepEqual(acceptChartAction(q, plan, current), plan);
  for (const change of [
    { scope: "another" },
    { pane: 1 },
    { venue: "binance-usdm" },
    { source: "unknown" },
    { point: 123 },
    { chart: archiveContext(rows.slice(0, -1)) },
    { chart: { ...context, selectedObjectId: "a" } },
    { chart: archiveContext(rows.map((r, i) => (i ? r : { ...r, volume: r.volume + 1 }))) },
  ])
    assert.equal(acceptChartAction(q, plan, { ...current, ...change }), null);
  for (const change of [
    { authority: "execute" },
    { command: { kind: "sql" } },
    { objectIds: ["forged"] },
    { evidence: [] },
    { price: 1 },
    { cutoff: 0 },
  ])
    assert.equal(acceptChartAction(q, { ...plan, ...change }, current), null);
  assert.equal(proposeChartAction("Switch to 8H", current), null);
  assert.equal(chartCommand("Switch to 1M"), null);
  assert.equal(updatedStudies(proposeChartAction("Add EMA 200", current), current)[0].period, 200);
  const early = { ...current, chart: archiveContext(rows.slice(0, 199)) };
  assert.equal(updatedStudies(proposeChartAction("Добавь EMA 200", early), early), null);
});
test("Stochastic high/low window, %D warmup, flat range and gap reset", () => {
  const study = { id: "stochastic", period: 3 };
  const r = rows.slice(0, 10).map((b, i) => ({ ...b, open: 10, high: 20, low: 10, close: 10 + i }));
  const [k, d] = calculateChartStudy(r, 14400000, study);
  assert.deepEqual(k, [null, null, 20, 30, 40, 50, 60, 70, 80, 90]);
  assert.deepEqual(d, [null, null, null, null, 30, 40, 50, 60, 70, 80]);
  assert.equal(
    calculateChartStudy(
      r.filter((_, i) => i !== 7),
      14400000,
      study,
    )[0].at(-1),
    null,
  );
  assert.equal(
    calculateChartStudy(
      r.map((b) => ({ ...b, high: 10, close: 10 })),
      14400000,
      study,
    )[0].at(-1),
    null,
  );
});
