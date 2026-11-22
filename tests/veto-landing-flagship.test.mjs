import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LANDING_BTC_WAIT_CASE, landingBtcArchive } from "../src/domain/veto-landing-btc-archive.ts";
import { landingSnapshotIsDelayed, prepareLandingSnapshot, projectLandingSnapshot } from "../src/domain/veto-landing-market.ts";
import { tradeRiskPreview } from "../src/domain/veto-trade-risk-preview.ts";
import { parseChartsCheckoutAvailability, verifiedChartsRenewalHref } from "../src/domain/veto-charts-billing-availability.ts";

test("the BTC archive preserves the exact OHLCV behind the WAIT case", () => {
  const original = JSON.parse(readFileSync(new URL("./fixtures/charts-hyperliquid-btc-4h.json", import.meta.url), "utf8"));
  const { rows, observedAt } = landingBtcArchive();
  const byOpen = new Map(original.map(row => [row.t, row]));
  for (const row of rows) {
    const source = byOpen.get(row.openTime);
    assert.equal(source.s, "BTC");
    assert.equal(source.i, "4h");
    assert.deepEqual([row.closeTime, row.open, row.high, row.low, row.close, row.volume, row.trades],
      [source.T, Number(source.o), Number(source.h), Number(source.l), Number(source.c), Number(source.v), source.n]);
  }
  const archive = prepareLandingSnapshot("BTC", "4H", rows, observedAt, "archive");
  assert.equal(archive.kind, "archive");
  assert.equal(archive.rows.length, 40);
  assert.deepEqual(archive.rows.slice(-3).map(row => row.close), [81_303, 80_535, 81_579]);
  assert.equal(new Date(archive.rows.at(-1).closeTime + 1).toISOString(), "2026-10-28T20:00:00.000Z");
  assert.equal(archive.analysis.latestPrice, 81_579);
});

test("the replay fixes the support before the break and records an unconfirmed entry", () => {
  const { rows } = landingBtcArchive();
  const episode = LANDING_BTC_WAIT_CASE;
  assert.ok(episode);
  const [context, first, next] = episode.closes;
  const historicalSlice = rows.filter(row => row.closeTime <= context.closeTime);
  const analyzed = prepareLandingSnapshot("BTC", "4H", historicalSlice, context.closeTime + 1, "archive");
  assert.equal(episode.support.source, "confirmed_pivots");
  assert.deepEqual(episode.support, analyzed.analysis.supports[0]);
  assert.equal(episode.support.price, 81_171);
  assert.deepEqual(episode.closes.map(candle => candle.close < episode.support.price), [false, true, false]);
  assert.equal(first.openTime, context.closeTime + 1);
  assert.equal(next.openTime, first.closeTime + 1);
});

test("a chart snapshot rejects the wrong timeframe and excludes the open candle", () => {
  const { rows, observedAt } = landingBtcArchive();
  const last = rows.at(-1);
  const next = { ...last, openTime: last.closeTime + 1, closeTime: last.closeTime + 14_400_000 };
  assert.equal(prepareLandingSnapshot("BTC", "1H", rows, observedAt), null);
  assert.equal(prepareLandingSnapshot("BTC", "4H", rows.slice(-35), observedAt), null);
  const snapshot = prepareLandingSnapshot("BTC", "4H", [...rows, next], observedAt);
  assert.equal(snapshot.kind, "recent");
  assert.equal(snapshot.rows.at(-1).closeTime, last.closeTime);
  assert.equal(landingSnapshotIsDelayed(snapshot, observedAt), false);
  assert.equal(landingSnapshotIsDelayed(snapshot, observedAt + 20_000_000), true);
});

test("the fixed display coordinate system round-trips observed prices", () => {
  const { rows, observedAt } = landingBtcArchive();
  const snapshot = prepareLandingSnapshot("BTC", "4H", rows, observedAt, "archive");
  const { candles, toPrice } = projectLandingSnapshot(snapshot);
  for (const [index, row] of snapshot.rows.entries()) {
    const plot = candles[index];
    for (const key of ["open", "high", "low", "close"]) {
      assert.ok(Math.abs(toPrice(plot[key]) - row[key]) < 1e-8);
    }
    assert.ok(plot.volume >= 0 && plot.volume <= 58);
  }
});

test("risk demo arithmetic includes stop distance and the stated round-trip cost", () => {
  const base = { side: "LONG", entry: 100, stop: 97, accountEquityUsd: 10_000,
    leverage: 2, maxAccountRiskPct: 1, estimatedRoundTripCostPct: .10 };
  const tooLarge = tradeRiskPreview({ ...base, positionUsd: 4_000 });
  const within = tradeRiskPreview({ ...base, positionUsd: 2_000 });
  assert.equal(tooLarge.estimatedTotalLossUsd, 124);
  assert.equal(within.estimatedTotalLossUsd, 62);
  assert.ok(tooLarge.warnings.includes("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED"));
  assert.ok(!within.warnings.includes("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED"));
  assert.equal(tooLarge.authorizesTrade, false);
  assert.equal(tradeRiskPreview({ ...base, positionUsd: 2_000, stop: 102 }), null);
});

test("HELIX and ordinary Pro checkout require separate server-advertised SKUs", () => {
  const closed = parseChartsCheckoutAvailability({ ready: false, plans: ["HELIX"] });
  assert.equal(verifiedChartsRenewalHref("HELIX", "monthly", closed), null);
  const ready = parseChartsCheckoutAvailability({ ready: true, plans: ["HELIX", "RESEARCH"] });
  assert.equal(verifiedChartsRenewalHref("HELIX", "monthly", ready), "/billing?plan=HELIX&cycle=monthly");
  assert.equal(verifiedChartsRenewalHref("PRO", "monthly", ready), null);
  assert.equal(verifiedChartsRenewalHref("HELIX", "annual", ready), null);
});
