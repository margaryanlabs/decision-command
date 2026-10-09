import test from "node:test";
import assert from "node:assert/strict";

import { evidencePresentationStatus } from "../src/domain/evidence-presentation.ts";

const status = (args = {}) => evidencePresentationStatus({
  hasSnapshot: true, trusted: true, ageMs: 300,
  freshnessLimitMs: 10_000, ...args,
});

test("fresh trusted evidence is LIVE", () => {
  assert.equal(status(), "LIVE");
  assert.equal(status({ ageMs: 5_000 }), "LIVE");
});

test("near-expiry evidence is labelled DELAYED before it becomes STALE", () => {
  assert.equal(status({ ageMs: 5_001 }), "DELAYED");
  assert.equal(status({ ageMs: 10_000 }), "DELAYED");
  assert.equal(status({ ageMs: 10_001 }), "STALE");
});

test("unknown source, stale transport or invalid clock never claims LIVE", () => {
  assert.equal(status({ hasSnapshot: false }), "UNAVAILABLE");
  assert.equal(status({ trusted: false }), "STALE");
  assert.equal(status({ ageMs: Infinity }), "STALE");
  assert.equal(status({ ageMs: NaN }), "STALE");
  assert.equal(status({ ageMs: -2_000 }), "STALE");
  assert.equal(status({ freshnessLimitMs: 0 }), "STALE");
});
