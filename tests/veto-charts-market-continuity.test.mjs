import assert from "node:assert/strict";
import test from "node:test";
import { reconcileClosedCandles } from "../src/data/market/chart-open-candle.ts";
import { compareChartMarket } from "../src/domain/chart-market-comparison.ts";
import { accountAssetHref, safeAuthReturn } from "../src/domain/veto-charts-account-route.ts";
import { chartLinkForHistoricalCandle, readRequestedChartClose } from "../src/domain/veto-charts-v74-market-links.ts";
import { calculateChartStudy, readChartStudies } from "../src/domain/chart-studies.ts";

import { paperRiskScenario } from "../src/domain/veto-paper-risk-scenario.ts";

const hour = 3_600_000;
const start = Date.UTC(2026, 10, 1);
const bar = (index, price = 100 + index, volume = 10) => ({
  openTime: start + index * hour,
  closeTime: start + (index + 1) * hour - 1,
  open: price, high: price + 1, low: price - 1, close: price, volume, trades: 1,
});

test("closed history backfills omissions and quarantines provider revisions", () => {
  const previous = [bar(0), bar(1), bar(2)];
  const revision = bar(1, 110);
  const first = reconcileClosedCandles(previous, [revision, bar(2), bar(3)], new Map(), "1h");
  assert.equal(first.accepted, false);
  assert.deepEqual(first.rows, [...previous, bar(3)]);
  const reaffirmed = reconcileClosedCandles(first.rows, [revision, bar(3), bar(4)], first.pending, "1h");
  assert.equal(reaffirmed.accepted, true);
  assert.deepEqual(reaffirmed.rows, [bar(0), revision, bar(2), bar(3), bar(4)]);
  assert.equal(reconcileClosedCandles(reaffirmed.rows, [bar(2)], new Map(), "1h").accepted, false);
  const retracted = reconcileClosedCandles(first.rows, [...previous, bar(3)], first.pending, "1h");
  assert.equal(retracted.accepted, true);
  assert.deepEqual(retracted.rows, [...previous, bar(3)]);
});

test("24h and 7d comparisons require actual aligned closed bars throughout the window", () => {
  const rows = Array.from({ length: 180 }, (_, i) => bar(i));
  const boundary = start + 179 * hour;
  const daily = compareChartMarket(rows, boundary, 24);
  assert.equal(daily.latest.close, 278);
  assert.equal(daily.baseline.close, 254);
  assert.equal(daily.baseVolume, 240);
  assert.ok(Math.abs(daily.returnPct - (278 / 254 - 1) * 100) < 1e-10);
  assert.equal(compareChartMarket(rows, boundary, 168).baseVolume, 1680);
  assert.equal(compareChartMarket(rows.filter((_, i) => i !== 165), boundary, 24), null);
  assert.equal(compareChartMarket(rows, boundary + 4 * hour, 168), null);
});

test("market context survives account login and historical links reject ambiguity", () => {
  const spot = "BINANCE:SPOT:BTCUSDT";
  const asset = accountAssetHref(spot, "4h");
  assert.equal(asset, "/account?view=asset&market=BINANCE%3ASPOT%3ABTCUSDT&interval=4h");
  assert.equal(safeAuthReturn("/login", "?returnTo=" + encodeURIComponent(asset)), asset);
  assert.equal(safeAuthReturn("/account", asset.slice(asset.indexOf("?"))), asset);
  const candle = bar(9).closeTime;
  const href = chartLinkForHistoricalCandle(spot, "1h", candle);
  const search = href.slice(href.indexOf("?"));
  assert.equal(readRequestedChartClose(search), candle);
  assert.equal(readRequestedChartClose(search + "&market=BTC"), null);
  assert.equal(readRequestedChartClose(search + "&at=" + candle), null);
  assert.equal(chartLinkForHistoricalCandle(spot, "1h", candle + 1), null);
});

test("advanced studies match reference values, warm up again after gaps and have no look-ahead", () => {
  const rows = Array.from({ length: 80 }, (_, i) => bar(i));
  const [adx, plus, minus] = calculateChartStudy(rows, hour, { id: "adx", period: 14 });
  assert.equal(adx[26], null);
  assert.equal(adx[27], 100);
  assert.equal(plus[14], 50);
  assert.equal(minus[14], 0);
  assert.equal(calculateChartStudy(rows, hour, { id: "supertrend", period: 10 })[0][20], 114);
  assert.deepEqual(calculateChartStudy([bar(0), bar(1, 90, 3), bar(2, 90, 6), bar(4), bar(5)], hour, { id: "obv", period: 1 })[0],
    [null, -3, -3, null, 10]);
  assert.deepEqual(calculateChartStudy([bar(0), bar(1, 20, 4), bar(3)], hour, { id: "volume-ma", period: 2 })[0],
    [null, 7, null]);
  const oscillating = rows.map((_, i) => bar(i, 100 + (i % 9) - 2 * (i % 4)));
  for (const id of ["adx", "stoch-rsi", "supertrend", "volume-ma", "obv"]) {
    const full = calculateChartStudy(oscillating, hour, { id, period: 7 });
    const prefix = calculateChartStudy(oscillating.slice(0, 47), hour, { id, period: 7 });
    assert.deepEqual(full.map(series => series.slice(0, 47)), prefix);
    assert.ok(prefix.some(series => series[46] !== null));
  }
  const legacy = { id: "ema", period: 21, color: "#888888", dashed: false };
  assert.deepEqual(readChartStudies([legacy]), [legacy]);
  assert.deepEqual(readChartStudies([{ ...legacy, width: 2, hidden: true }]), [{ ...legacy, width: 2, hidden: true }]);
});


test("Paper shock uses only the selected run's dated ledger price and held quantity", () => {
  const run = { last_observed_at: new Date(start).toISOString(), equity: 900,
    portfolio: { qty: 0.02, highWater: 1000, lastPrice: 60_000 } };
  assert.deepEqual(paperRiskScenario(run, -5, start + hour),
    { at: start, exposure: 1200, pnl: -60, drawdown: 10 });
  assert.equal(paperRiskScenario(run, -5, start - 1).exposure, null);
  assert.equal(paperRiskScenario({ ...run, portfolio: { ...run.portfolio, lastPrice: null } }, -5, start).pnl, null);
  assert.equal(paperRiskScenario(run, -101, start).pnl, null);
  assert.equal(paperRiskScenario({ ...run, portfolio: { ...run.portfolio, qty: 0 } }, 10, start).pnl, 0);
});
