import test from "node:test";
import assert from "node:assert/strict";
import { archive, episode, initial, days } from "../src/components/charts/genesis/iii/archive.ts";
import { replay, studyRows } from "../src/components/charts/genesis/iii/study.ts";
import { safeAuthReturn } from "../src/domain/veto-charts-account-route.ts";
import {
  chartLinkForHistoricalCandle,
  readRequestedChartClose,
} from "../src/domain/veto-charts-v74-market-links.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import { analyzeAutoChart } from "../src/domain/auto-chart-analysis.ts";
import { exactCandleEvidence } from "../src/domain/veto-exact-candle-evidence.ts";
test("The Genesis III case starts before the support test. Daily bars are complete UTC sessions", () => {
  assert.equal(initial, 77);
  assert.deepEqual(
    episode.closes.map((c) => c.close),
    [81303, 80535, 81579],
  );
  assert.equal(episode.support.price, 81171);
  assert.equal(studyRows.at(-1).close, 81303);
  assert.deepEqual(days(archive), days(studyRows));
  assert.equal(days(studyRows).length, 12);
  for (const d of days(studyRows)) {
    const group = studyRows.filter((c) => c.openTime >= d.openTime && c.closeTime <= d.closeTime);
    assert.equal(group.length, 6);
    assert.equal(d.openTime % 86400000, 0);
    assert.equal(
      d.volume,
      group.reduce((a, c) => a + c.volume, 0),
    );
    assert.equal(d.high, Math.max(...group.map((c) => c.high)));
    assert.equal(d.low, Math.min(...group.map((c) => c.low)));
    assert.equal(d.close, group[5].close);
  }
});
test("Native confirmed structure and the exact evidence timestamp survive navigation", () => {
  const result = analyzeChartStructure(
    analyzeAutoChart(studyRows, "4h", studyRows.at(-1).closeTime + 1),
  );
  for (const label of ["HH", "HL", "LH", "LL"])
    assert.ok(result.swings.some((s) => s.label === label));
  assert.ok(result.events.some((s) => s.kind === "BOS_UP"));
  for (const [rows, frame] of [
    [archive, "4h"],
    [days(studyRows), "1d"],
  ])
    for (const c of rows) {
      const href = chartLinkForHistoricalCandle("BTC", frame, c.closeTime);
      assert.equal(
        readRequestedChartClose(href.slice(href.indexOf("?")) + "&lang=ru"),
        c.closeTime,
      );
      assert.equal(
        exactCandleEvidence(rows, c.closeTime, c.closeTime + 1, c.closeTime - c.openTime + 1).close,
        c.close,
      );
    }
});
test("Email return is restricted to the public replay, known step, scenario and language", () => {
  const route = (path) => safeAuthReturn("/register", "?returnTo=" + encodeURIComponent(path));
  for (const lang of ["en", "ru"])
    for (const step of [0, 1, 2])
      for (const scenario of [0, 1, 2]) {
        const valid = "/?case=" + step + "&resume=decision-" + scenario + "&lang=" + lang;
        assert.equal(route(valid), valid);
        for (const invalid of [
          valid + "#pricing",
          valid + "&next=foo",
          "//example.org" + valid,
          valid.replace("decision-" + scenario, "decision-9"),
          valid.replace("case=", "case=1&case="),
        ])
          assert.equal(route(invalid), "/account");
      }
});
test("Historical exercise uses next opens, both fees, no future replay candles and identical benchmark slots", () => {
  for (const [lookback, baseline, n, net] of [
    [3, false, 31, -49.85],
    [6, false, 29, -59.89],
    [6, true, 70, -72.25],
  ]) {
    const r = replay(lookback, baseline);
    assert.equal(r.log.length, n);
    assert.equal(Number(r.net.toFixed(2)), net);
    let cash = 10000,
      peak = 10000,
      worst = 0;
    for (const item of r.log) {
      const i = studyRows.findIndex((c) => c.closeTime === item.at);
      assert.ok(i >= 6 && i + 2 <= initial);
      assert.ok(baseline || studyRows[i].close > studyRows[i - lookback].close);
      const ratio = studyRows[i + 2].open / studyRows[i + 1].open;
      cash += cash * 0.1 * (ratio - 1 - (1 + ratio) * 0.0005);
      peak = Math.max(peak, cash);
      worst = Math.max(worst, 100 * (1 - cash / peak));
      assert.ok(Math.abs(cash - item.balance) < 1e-8);
    }
    assert.ok(Math.abs(worst - r.drawdown) < 1e-8);
  }
});
