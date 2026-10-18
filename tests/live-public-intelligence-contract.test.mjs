import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  classifyOpportunity, isNewVerifiedEntry, rankOpportunities,
} from "../src/domain/live-opportunity-radar.ts";

const now = Date.parse("2026-10-18T11:00:00Z");
const observed = (state = "ENTER_LONG") => {
  const entry = state.startsWith("ENTER");
  return {
    symbol: "BTC", state, priceState: "LIVE", isLive: true,
    hydrating: false, evidencePhase: "LIVE", updatedAt: now - 1000,
    decision: {
      source: entry ? "ADMISSION" : "MARKET_SAFETY",
      observedAt: now - 1000, expiresAt: entry ? now + 20000 : null,
      evidenceId: "BTC:verified:decision",
      conflict: false,
      admission: entry ? { symbol: "BTC", action: state } : null,
    },
  };
};

test("opt-in alert fires only for a newly published, verified, non-expired entry", () => {
  const snap = observed();
  assert.equal(isNewVerifiedEntry(snap, now, now - 2500), true);
  assert.equal(isNewVerifiedEntry(snap, now, now - 500), false);
  assert.equal(isNewVerifiedEntry(snap, now, 0), false);
  assert.equal(isNewVerifiedEntry(snap, now, Number.NaN), false);
  assert.equal(isNewVerifiedEntry(observed("WAIT"), now, now - 2500), false);
  assert.equal(isNewVerifiedEntry(observed("VETO"), now, now - 2500), false);
  assert.equal(isNewVerifiedEntry({ ...snap, evidencePhase: "STALE" }, now, now - 2500), false);
  assert.equal(isNewVerifiedEntry({ ...snap, hydrating: true }, now, now - 2500), false);
  assert.equal(isNewVerifiedEntry({ ...snap, decision: { ...snap.decision, conflict: true } }, now, now - 2500), false);
  assert.equal(isNewVerifiedEntry({ ...snap, decision: { ...snap.decision, expiresAt: now - 1 } }, now, now - 2500), false);
  assert.equal(classifyOpportunity({ ...snap, decision: { ...snap.decision, expiresAt: null } }, now), "OFFLINE");
});

test("a cached or expired entry never outranks fresh WAIT", () => {
  const cached = { ...observed(), hydrating: true };
  const rows = rankOpportunities([cached, observed("WAIT")], now);
  assert.equal(rows[0].status, "WAIT");
  assert.equal(rows[1].status, "OFFLINE");
});

test("public evidence is wired to existing auditable views, never fabricated model profits", () => {
  const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const page = read("src/routes/live.tsx");
  const board = read("src/components/public/live-opportunity-board.tsx");
  const proof = read("src/components/public/live-performance-panel.tsx");
  const alert = read("src/hooks/use-live-entry-alerts.ts");
  assert.match(page, /<LivePerformancePanel symbol={snapshot.symbol} \/>/);
  assert.match(page, /classifyOpportunity\(item, radar.now\)/);
  assert.match(proof, /usePublicProofOfIntelligence\(symbol\)/);
  assert.match(proof, /quality.horizons.find/);
  assert.match(proof, /quality.closedLoopCount/);
  assert.match(proof, /edge.status === "UNAVAILABLE"/);
  assert.match(proof, /to="\/live\/\$proofSlug"/);
  assert.match(board, /useLiveEntryAlerts\(snapshots, now, ru\)/);
  assert.match(alert, /Notification.requestPermission\(\)/);
  assert.match(alert, /snapshot.decision.evidenceId/);
  assert.match(alert, /window.localStorage.setItem\(key, id\)/);
  assert.doesNotMatch(proof, /Math.random|fakePnL|mockWinRate/);
});
