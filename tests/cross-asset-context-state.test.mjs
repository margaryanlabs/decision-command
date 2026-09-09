import assert from "node:assert/strict";
import test from "node:test";
import {
  DAILY_CONTEXT_MAX_AGE_MS,
  classifyCrossAssetContext,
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

test("invalid values and impossible future observations surface as ERROR", () => {
  assert.equal(classifyCrossAssetContext(row({ value: "." }), now, "LIVE"), "ERROR");
  assert.equal(classifyCrossAssetContext(row({ value: "not-a-number" }), now, "LIVE"), "ERROR");
  assert.equal(classifyCrossAssetContext(row({ observed_at: "invalid" }), now, "LIVE"), "ERROR");
  assert.equal(
    classifyCrossAssetContext(row({ observed_at: new Date(now + 10 * 60_000).toISOString() }), now, "LIVE"),
    "ERROR",
  );
});
