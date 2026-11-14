import assert from "node:assert/strict";
import test from "node:test";
import { analyzeAutoChart, closedAutoChartCandles } from "../src/domain/auto-chart-analysis.ts";

// Deterministic exchange-like candles, never generated inside production logic.
const SPAN = 3_600_000;
const BASE = 1_780_000_000_000;
function series(n = 150) {
  return Array.from({ length: n }, (_, i) => {
    const base = 100 + i * .17 + Math.sin(i * .6) * 2.5;
    return {
      openTime: BASE + i * SPAN,
      closeTime: BASE + (i + 1) * SPAN - 1,
      open: base - .4, high: base + 1.25, low: base - 1.4,
      close: base + .3, volume: 200 + i, trades: 40,
    };
  });
}
const now = BASE + 150 * SPAN + 1500;


test("inclusive exchange candle end must not be counted as closed until T plus 1ms", () => {
  const source = series(60);
  const closeT = source.at(-1).closeTime;
  const exactlyAtT = closedAutoChartCandles(source, "1h", closeT);
  assert.equal(exactlyAtT.length, 59,
    "T is the inclusive final millisecond, not proof the candle is closed");
  assert.ok(exactlyAtT.every((bar) => bar.closeTime < closeT),
    "no analyzer candle may have an as-of time later than its source receipt");
  assert.equal(analyzeAutoChart(source, "1h", closeT).status, "INSUFFICIENT",
    "premature 60th bar must not manufacture a READY analysis");

  const immediatelyAfter = closedAutoChartCandles(source, "1h", closeT + 1);
  assert.equal(immediatelyAfter.length, 60);
  const ready = analyzeAutoChart(source, "1h", closeT + 1);
  assert.equal(ready.status, "READY",
    "closed 60th candle becomes available one millisecond after inclusive end");
  assert.equal(ready.lastCloseTime, closeT);
});

test("rejects an incomplete current bar, malformed prices and future candles", () => {
  const rows = series();
  const future = { ...rows.at(-1), openTime: now + SPAN, closeTime: now + 2 * SPAN };
  const malformed = { ...rows[0], openTime: BASE - SPAN, closeTime: BASE - 1, low: 1000 };
  const accepted = closedAutoChartCandles([...rows, future, malformed], "1h", now);
  assert.equal(accepted.length, 150);
  assert.equal(accepted.at(-1).close, rows.at(-1).close);
});

test("normalizes out-of-order duplicate bars and preserves only the latest contiguous segment", () => {
  const rows = series();
  const gap = [...rows.slice(0, 100), ...rows.slice(112)];
  const accepted = closedAutoChartCandles(gap.toReversed(), "1h", now);
  assert.equal(accepted.length, 38);
  assert.equal(analyzeAutoChart(gap, "1h", now).status, "INSUFFICIENT");
});

test("closed-candle engine supplies observed only math and bounded support/resistance", () => {
  const result = analyzeAutoChart(series(), "1h", now);
  assert.equal(result.status, "READY");
  assert.equal(result.rows.length, 150);
  assert.ok(result.atr14 > 0);
  assert.ok(result.rsi14 >= 0 && result.rsi14 <= 100);
  assert.equal(result.ema20.filter((v) => v !== null).length, 131);
  assert.equal(result.ema50.filter((v) => v !== null).length, 101);
  assert.equal(result.fibonacci.length, 5);
  assert.ok(result.supports.every((v) => v.price < result.latestPrice));
  assert.ok(result.resistances.every((v) => v.price > result.latestPrice));
  assert.ok(result.confirmedHighs.every((p) => p.index <= 146));
});

test("stale data never becomes an authorized current scenario", () => {
  const result = analyzeAutoChart(series(), "1h", now + 5 * SPAN);
  assert.equal(result.status, "STALE");
});


test("last-bar return must not inherit a 20-bar regime change",()=>{
  const rows=series();
  const last=rows.at(-1);
  rows[rows.length-1]={...last,
    open:66_755.91, high:67_460.01, low:66_456,
    close:67_165.42, volume:3_414.10571};
  const result=analyzeAutoChart(rows,"1h",now);
  assert.equal(result.status,"READY");
  const expected=(67_165.42/66_755.91-1)*100;
  assert.ok(Math.abs(result.closeToOpenPct-expected)<1e-10);
  assert.ok(Math.abs(result.closeToOpenPct-0.6134)<0.001,
    "Actual bar return is approximately +0.6134%, not the 20-bar trend");
  assert.ok(Math.abs(result.regimeReturn20BarsPct-result.closeToOpenPct)>1,
    "Regime return must retain its own separate 20-bar window");
  assert.equal(result.lastChangePct,result.regimeReturn20BarsPct,
    "Legacy internal regime return remains stable for previous engine consumers");
  assert.ok(Number.isFinite(result.closeToPrevClosePct));
  assert.notEqual(result.closeToPrevClosePct,result.closeToOpenPct);
});

test("bar, previous close and 20-bar returns fail closed on insufficient history",()=>{
  const result=analyzeAutoChart(series(20),"1h",BASE+20*SPAN+1);
  assert.equal(result.status,"INSUFFICIENT");
  for(const key of ["closeToOpenPct","closeToPrevClosePct","regimeReturn20BarsPct"])
    assert.equal(result[key],null,key);
});

test("chart percentages are labelled with explicit time windows",()=>{
  const {readFileSync}=await import("node:fs");
  const terminal=readFileSync(new URL("../src/components/charts/veto-terminal-v18.tsx",import.meta.url),"utf8");
  const nowEngine=readFileSync(new URL("../src/domain/veto-charts-now.ts",import.meta.url),"utf8");
  const shell=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
  assert.match(terminal,/const change = receipt\.state/);
  assert.match(terminal,/result\.closeToOpenPct/);
  assert.match(terminal,/bar open → close/);
  assert.match(terminal,/data-v172-close-change/);
  assert.match(terminal,/data-v172-regime-change/);
  assert.doesNotMatch(terminal,/за закрытую свечу/);
  assert.match(nowEngine,/changePct: ready && valid\(result\.closeToOpenPct\)/);
  assert.match(shell,/\? \(ru \? " · свеча " : " · bar "\)/);
});
