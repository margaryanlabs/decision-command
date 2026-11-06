import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  CATALOG_READY_TTL_MS,
  CATALOG_DEGRADED_RETRY_MS,
  CATALOG_RESUME_THROTTLE_MS,
  nextCatalogCheckDelay,
  shouldPollAfterResume,
  shouldRecheckCatalogAfterResume,
} from "../src/domain/veto-market-catalog-freshness.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("verified market catalog expires after 15 minutes, not permanently", () => {
  const t = 1_800_000_000_000;
  assert.equal(CATALOG_READY_TTL_MS, 900_000);
  assert.equal(nextCatalogCheckDelay("loading", t, t), null);
  assert.equal(nextCatalogCheckDelay("ready", t, t), CATALOG_READY_TTL_MS);
  assert.equal(nextCatalogCheckDelay("ready", t + 300_000, t), 600_000);
  assert.equal(nextCatalogCheckDelay("ready", t + 900_001, t), 1_000);
  assert.equal(shouldRecheckCatalogAfterResume("ready", t + 899_999, t, false), false);
  assert.equal(shouldRecheckCatalogAfterResume("ready", t + 900_000, t, false), true);
  assert.equal(shouldRecheckCatalogAfterResume("ready", t + 1_000, t, true), false,
    "a fresh verified listing must not be fetched repeatedly just for connectivity");
});

test("partial/unverified catalog retries at bounded 2-minute intervals", () => {
  const t = 1_800_000_000_000;
  assert.equal(CATALOG_DEGRADED_RETRY_MS, 120_000);
  assert.equal(nextCatalogCheckDelay("degraded", t, t), 120_000);
  assert.equal(nextCatalogCheckDelay("degraded", t + 50_000, t), 70_000);
  assert.equal(nextCatalogCheckDelay("degraded", t + 120_000, t), 1_000);
  assert.equal(shouldRecheckCatalogAfterResume("degraded", t + 29_999, t, false), false);
  assert.equal(shouldRecheckCatalogAfterResume("degraded", t + 30_000, t, false), true);
  assert.equal(shouldRecheckCatalogAfterResume("degraded", t + 2_000, t, true), true,
    "a real offline-online event must recover an unverified source immediately");
});

test("focus storms are throttled, genuine connectivity recovery is not", () => {
  const t = 1_800_000_000_000;
  assert.equal(CATALOG_RESUME_THROTTLE_MS, 30_000);
  assert.equal(shouldPollAfterResume(t + 1_000, t, false), false);
  assert.equal(shouldPollAfterResume(t + 29_999, t, false), false);
  assert.equal(shouldPollAfterResume(t + 30_000, t, false), true);
  assert.equal(shouldPollAfterResume(t + 1_000, t, true), true);
  assert.equal(shouldRecheckCatalogAfterResume("loading", t + 31_000, t, true), false,
    "ongoing exchange request must never multiply due to focus/online events");
});

test("invalid clock inputs fail closed and do not schedule runaway timers", () => {
  const t = 1_800_000_000_000;
  assert.equal(nextCatalogCheckDelay("ready", NaN, t), CATALOG_READY_TTL_MS);
  assert.equal(nextCatalogCheckDelay("degraded", t - 5_000, t), CATALOG_DEGRADED_RETRY_MS);
  assert.equal(shouldPollAfterResume(NaN, t, false), false);
  assert.equal(shouldRecheckCatalogAfterResume("ready", NaN, t, false), false);
});

test("real V51 React effects keep cancellation, visibility and source credibility", () => {
  const s = read("src/components/charts/veto-charts-experience.tsx");
  const market = read("src/data/market/market-intelligence.ts");
  assert.match(s,/nextCatalogCheckDelay\(catalogStatus, Date\.now\(\), lastCatalogAttemptRef\.current\)/);
  assert.match(s,/if \(document\.visibilityState !== "hidden" && navigator\.onLine\)/);
  assert.match(s,/return \(\) => window\.clearTimeout\(timer\)/);
  assert.match(s,/window\.addEventListener\("offline", onOffline\)/);
  assert.match(s,/window\.removeEventListener\("offline", onOffline\)/);
  assert.match(s,/shouldPollAfterResume\(now, lastResumePollRef\.current, networkRestored\)/);
  assert.match(s,/shouldRecheckCatalogAfterResume\(\s*catalogStatus, now, lastCatalogAttemptRef\.current, networkRestored,/);
  assert.match(s,/setPerpOk\(false\);\s*setSpotOk\(false\);/);
  assert.match(s,/closedAutoChartCandles\(rows, interval, requestStartedAt - 1\)/);
  assert.match(s,/current\.failed \|\| current\.pending \|\| !isChartSourceFetchRecent/);
  assert.match(market,/if \(!perpMarkets\.length && !spotMarkets\.length\)/);
});
