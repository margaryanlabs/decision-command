import test from "node:test";
import assert from "node:assert/strict";
import { cockpitReadout } from "../src/domain/veto-cockpit-readout.ts";

const defaults = { available: true, replaying: false, spot: false,
  primaryDirection: null, trackedDirection: null, evaluationState: null, hasConditional: false };
const view = (patch = {}) => cockpitReadout({ ...defaults, ...patch });

test("WAIT, LONG and SHORT are derived from verified hypotheses, not buttons or trade approval", () => {
  assert.deepEqual(view(), { label: "NO TRADE", phase: "wait", side: "flat", authorizesTrade: false });
  assert.equal(view({ hasConditional: true }).label, "WAIT");
  assert.deepEqual(view({ primaryDirection: "ABOVE", hasConditional: true }), {
    label: "WATCH LONG", phase: "watch", side: "up", authorizesTrade: false,
  });
  assert.deepEqual(view({ primaryDirection: "BELOW", hasConditional: true }), {
    label: "WATCH SHORT", phase: "watch", side: "down", authorizesTrade: false,
  });
});

test("spot uses BUY/SELL without implying borrowed shorts", () => {
  assert.equal(view({ spot: true, primaryDirection: "ABOVE", hasConditional: true }).label, "WATCH BUY");
  assert.equal(view({ spot: true, primaryDirection: "BELOW", hasConditional: true }).label, "WATCH SELL");
  assert.equal(view({ spot: true, trackedDirection: "ABOVE", evaluationState: "CONFIRMED" }).label, "BUY SETUP");
  assert.equal(view({ spot: true, trackedDirection: "BELOW", evaluationState: "CONFIRMED" }).label, "SELL SETUP");
});

test("two closed-bar confirmation alone can enable a research SETUP, never trade authorization", () => {
  assert.equal(view({ trackedDirection: "BELOW", evaluationState: "WATCHING" }).label, "WATCH SHORT");
  assert.equal(view({ trackedDirection: "BELOW", evaluationState: "CONFIRMING" }).label, "CONFIRMING SHORT");
  assert.deepEqual(view({ trackedDirection: "BELOW", evaluationState: "CONFIRMED" }), {
    label: "SHORT SETUP", phase: "confirmed", side: "down", authorizesTrade: false,
  });
  assert.equal(view({ trackedDirection: "ABOVE", evaluationState: "CONFIRMED" }).label, "LONG SETUP");
});

test("stale, replay, invalidated and expired evidence never leave a directional signal active", () => {
  for (const patch of [
    { available: false, trackedDirection: "ABOVE", evaluationState: "CONFIRMED" },
    { replaying: true, primaryDirection: "BELOW" },
    { trackedDirection: "ABOVE", evaluationState: "INVALIDATED" },
    { trackedDirection: "BELOW", evaluationState: "EXPIRED" },
    { trackedDirection: "BELOW", evaluationState: "DATA_UNAVAILABLE" },
  ]) {
    const result = view(patch);
    assert.equal(result.side, "flat");
    assert.equal(result.authorizesTrade, false);
  }
  assert.equal(view({ available: false, primaryDirection: "ABOVE" }).label, "DATA UNAVAILABLE");
  assert.equal(view({ replaying: true, primaryDirection: "ABOVE" }).label, "REPLAY");
  assert.equal(view({ trackedDirection: "ABOVE", evaluationState: "INVALIDATED" }).label, "INVALIDATED");
  assert.equal(view({ trackedDirection: "BELOW", evaluationState: "EXPIRED" }).label, "EXPIRED");
});

test("owner-tracked scenario takes precedence over the alternative directional hypothesis", () => {
  const result = view({ primaryDirection: "ABOVE", trackedDirection: "BELOW", evaluationState: "WATCHING" });
  assert.equal(result.label, "WATCH SHORT");
  assert.equal(result.side, "down");
  assert.equal(result.authorizesTrade, false);
});
