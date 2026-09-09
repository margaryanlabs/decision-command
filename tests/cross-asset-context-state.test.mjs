import assert from "node:assert/strict";
import test from "node:test";
import {
  DAILY_CONTEXT_MAX_AGE_MS,
  REALTIME_CONTEXT_MAX_AGE_MS,
  classifyCrossAssetContext,
  crossAssetMaxAgeMs,
} from "../src/data/intelligence/use-cross-asset-context.ts";

const now = Date.parse("2026-09-09T12:00:00Z");
const row = (changes = {}) => ({
  symbol: "US10Y",
  asset_class: "rates",
  provider: "fred",
  series_id: "DGS10",
  observed_at: new Date(now - 60_000).toISOString(),
  ingested_at: new Date(now).toISOString(),
  value: 4.78,
  unit: "percent",
  frequency: "daily",
  source_reference: "fred:DGS10",
  metadata: { decision_authority: false },
  ...changes,
});

test("cross-asset states distinguish loading, unavailable and provider error", () => {
  assert.equal(classifyCrossAssetContext(undefined, now, "CONNECTING"), "LOADING");
  assert.equal(classifyCrossAssetContext(undefined, now, "LIVE"), "UNAVAILABLE");
  assert.equal(classifyCrossAssetContext(undefined, now, "DEGRADED"), "ERROR");
});

test("daily context becomes stale after the weekend-aware freshness window", () => {
  assert.equal(classifyCrossAssetContext(row(), now, "LIVE"), "LIVE");
  assert.equal(
    classifyCrossAssetContext(
      row({ observed_at: new Date(now - DAILY_CONTEXT_MAX_AGE_MS - 1).toISOString() }),
      now,
      "LIVE",
    ),
    "STALE",
  );
  assert.equal(classifyCrossAssetContext(row(), now, "DEGRADED"), "STALE");
});

test("intraday context uses provider max-age metadata instead of the daily grace window", () => {
  const marketRow = row({
    symbol: "NVDA",
    asset_class: "equity",
    provider: "massive",
    series_id: "NVDA",
    frequency: "realtime",
    observed_at: new Date(now - 90_000).toISOString(),
    value: 188.25,
    unit: "usd_per_share",
    metadata: { max_age_seconds: 120, quality_flags: [] },
  });
  assert.equal(crossAssetMaxAgeMs(marketRow), 120_000);
  assert.equal(classifyCrossAssetContext(marketRow, now, "LIVE"), "LIVE");
  assert.equal(
    classifyCrossAssetContext(
      { ...marketRow, observed_at: new Date(now - 120_001).toISOString() },
      now,
      "LIVE",
    ),
    "STALE",
  );
});

test("realtime context falls back to a strict two-minute max age", () => {
  const marketRow = row({
    symbol: "SPX",
    asset_class: "index",
    provider: "massive",
    frequency: "realtime",
    value: 6500,
    metadata: {},
  });
  assert.equal(crossAssetMaxAgeMs(marketRow), REALTIME_CONTEXT_MAX_AGE_MS);
});

test("provider-declared non-realtime snapshots never render as LIVE", () => {
  assert.equal(
    classifyCrossAssetContext(
      row({
        symbol: "NDX",
        asset_class: "index",
        provider: "massive",
        frequency: "realtime",
        value: 24000,
        metadata: { max_age_seconds: 120, quality_flags: ["NON_REALTIME_PROVIDER_STATE"] },
      }),
      now,
      "LIVE",
    ),
    "STALE",
  );
});

test("invalid values and impossible future observations surface as ERROR", () => {
  assert.equal(classifyCrossAssetContext(row({ value: "." }), now, "LIVE"), "ERROR");
  assert.equal(classifyCrossAssetContext(row({ value: "not-a-number" }), now, "LIVE"), "ERROR");
  assert.equal(classifyCrossAssetContext(row({ value: 0 }), now, "LIVE"), "ERROR");
  assert.equal(classifyCrossAssetContext(row({ observed_at: "invalid" }), now, "LIVE"), "ERROR");
  assert.equal(
    classifyCrossAssetContext(row({ observed_at: new Date(now + 10 * 60_000).toISOString() }), now, "LIVE"),
    "ERROR",
  );
});
