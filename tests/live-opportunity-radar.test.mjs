import assert from "node:assert/strict";
import test from "node:test";
import { classifyOpportunity, rankOpportunities, filterOpportunities } from "../src/domain/live-opportunity-radar.ts";

const now = Date.parse("2026-10-18T12:00:00Z");
function row(symbol, state = "ENTER_LONG") {
  const entry = state.startsWith("ENTER");
  return {
    symbol, state, isLive: true, hydrating: false, evidencePhase: "LIVE",
    priceState: "LIVE", updatedAt: now - 2000,
    decision: {
      source: entry ? "ADMISSION" : "MARKET_SAFETY",
      observedAt: now - 2000, expiresAt: entry ? now + 5000 : null,
      conflict: false, evidenceId: symbol + state,
      admission: entry ? { symbol, action: state } : null,
    },
  };
}
test("public recommendation must have current independently confirmed evidence", () => {
  const base = row("BTC");
  assert.equal(classifyOpportunity(base, now), "ENTRY");
  assert.equal(classifyOpportunity({ ...base, isLive: false }, now), "OFFLINE");
  assert.equal(classifyOpportunity({ ...base, hydrating: true }, now), "OFFLINE");
  assert.equal(classifyOpportunity({ ...base, priceState: "STALE" }, now), "OFFLINE");
  assert.equal(classifyOpportunity({ ...base, evidencePhase: "STALE" }, now), "OFFLINE");
  assert.equal(classifyOpportunity({ ...base, decision: { ...base.decision, expiresAt: now } }, now), "OFFLINE");
  assert.equal(classifyOpportunity({ ...base, decision: { ...base.decision, conflict: true } }, now), "OFFLINE");
  assert.equal(classifyOpportunity({ ...base, decision: { ...base.decision, admission: { action: "ENTER_LONG", symbol: "ETH" } } }, now), "OFFLINE");
});
test("ranking and interactive filtering never transform a WAIT or VETO into ENTRY", () => {
  const ranked = rankOpportunities([row("DOGE", "VETO"),row("SOL", "WAIT"),row("ETH", "ENTER_SHORT")], now);
  assert.deepEqual(ranked.map(x => x.status), ["ENTRY", "WAIT", "VETO"]);
  assert.deepEqual(filterOpportunities(ranked, "entries").map(x => x.snapshot.symbol), ["ETH"]);
  assert.deepEqual(filterOpportunities(ranked, "all", "sol").map(x => x.snapshot.symbol), ["SOL"]);
});
