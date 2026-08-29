import assert from "node:assert/strict";
import test from "node:test";

import { buildReleaseReadiness, summarizeReleaseReadiness } from "../src/domain/release-readiness.ts";

const healthy = {
  releaseIdentityEmbedded: true,
  supabaseEnvConfigured: true,
  readModelsLive: true,
  workerLive: true,
  marketSafetyFresh: true,
  tradeAdmissionFresh: true,
  capitalAuthority: "PAPER_SERVER",
  botControlLive: true,
  derivativesPolicyLive: true,
  liveExecutionDisabled: true,
};

test("server-paper release candidate can pass preflight without live-money authority", () => {
  const summary = summarizeReleaseReadiness(buildReleaseReadiness(healthy));
  assert.equal(summary.ready, true);
  assert.equal(summary.pass, summary.total);
});

test("missing Supabase and worker are hard release blockers", () => {
  const checks = buildReleaseReadiness({ ...healthy, supabaseEnvConfigured: false, readModelsLive: false, workerLive: false });
  const summary = summarizeReleaseReadiness(checks);
  assert.equal(summary.ready, false);
  assert.ok(summary.blocked >= 3);
});

test("local paper fallback is useful but not production-ready persistence", () => {
  const checks = buildReleaseReadiness({ ...healthy, capitalAuthority: "PAPER_LOCAL" });
  const capital = checks.find((c) => c.id === "capital");
  assert.equal(capital?.state, "WAIT");
  assert.equal(summarizeReleaseReadiness(checks).ready, false);
});

test("enabling live execution before preflight completion is a blocker", () => {
  const checks = buildReleaseReadiness({ ...healthy, liveExecutionDisabled: false });
  const lock = checks.find((c) => c.id === "live_lock");
  assert.equal(lock?.state, "BLOCKED");
  assert.equal(summarizeReleaseReadiness(checks).ready, false);
});

test("missing release SHA keeps candidate in WAIT even with healthy infrastructure", () => {
  const checks = buildReleaseReadiness({ ...healthy, releaseIdentityEmbedded: false });
  assert.equal(checks.find((c) => c.id === "release_identity")?.state, "WAIT");
  assert.equal(summarizeReleaseReadiness(checks).ready, false);
});
