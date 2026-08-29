import assert from "node:assert/strict";
import test from "node:test";

import { dependencyDiagnostic } from "../src/domain/dependency-diagnostics.ts";

test("missing Supabase env is a blocking configuration failure", () => {
  const d = dependencyDiagnostic("SUPABASE_ENV_MISSING");
  assert.equal(d.severity, "BLOCKED");
  assert.match(d.action, /VITE_SUPABASE_URL/);
  assert.match(d.action, /VITE_SUPABASE_PUBLISHABLE_KEY/);
});

test("stale worker evidence is blocking rather than silently trusted", () => {
  const d = dependencyDiagnostic("WORKER_HEARTBEAT_STALE");
  assert.equal(d.severity, "BLOCKED");
  assert.match(d.explanation, /Stored read-model rows/);
});

test("unknown stale read models remain fail-closed", () => {
  const d = dependencyDiagnostic("SOME_NEW_READ_MODEL_STALE");
  assert.equal(d.severity, "BLOCKED");
  assert.match(d.title, /stale/i);
});

test("connecting is informational, not falsely healthy", () => {
  const d = dependencyDiagnostic("MARKET_SAFETY_CONNECTING");
  assert.equal(d.severity, "INFO");
});

test("unreachable dependencies remain blocking", () => {
  const d = dependencyDiagnostic("VENUE_HEALTH_READ_MODEL_UNREACHABLE");
  assert.equal(d.severity, "BLOCKED");
});
