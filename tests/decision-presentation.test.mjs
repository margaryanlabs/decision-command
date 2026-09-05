import assert from "node:assert/strict";
import test from "node:test";
import {
  confidencePercent,
  evidenceFresh,
  latestByKey,
  marketEvidenceFresh,
  scorePercent,
} from "../src/domain/evidence-freshness.ts";
import {
  appendDecisionEvent,
  projectDecision,
  readSessionEvents,
  trustedAdmission,
} from "../src/domain/decision-presentation.ts";
import { normalizeAssetSymbol, ASSET_CATALOG } from "../src/domain/asset-catalog.ts";

const now = Date.parse("2026-09-01T12:00:00Z");
const iso = (delta = 0) => new Date(now + delta).toISOString();
const admission = (changes = {}) => ({
  symbol: "BTC",
  direction: "long",
  event_ts: iso(-2_000),
  expires_at: iso(15_000),
  action: "ENTER_LONG",
  candidate_action: "ENTER_LONG",
  confidence: 0.73,
  score: 81,
  evidence_coverage: 96,
  hard_vetoes: [],
  review_reasons: [],
  reevaluate_when: ["Liquidity recovers"],
  factors: { microstructure: 40, liquidity_penalty: 5 },
  model_version: "admission-test",
  ...changes,
});
const safety = (changes = {}) => ({
  symbol: "BTC",
  event_ts: iso(-3_000),
  expires_at: iso(15_000),
  verdict: "CLEAN",
  safety_score: 94,
  market_state: "READY",
  market_state_event_ts: iso(-1_000),
  reasons: [],
  reevaluate_when: [],
  model_version: "safety-test",
  ...changes,
});
const project = (changes = {}) =>
  projectDecision({
    symbol: "BTC",
    rows: [admission()],
    safety: safety(),
    safetyTrusted: true,
    marketLive: true,
    now,
    ...changes,
  });

test("confidence and coverage have explicit different scales", () => {
  assert.equal(confidencePercent(1), 100);
  assert.equal(scorePercent(1), 1);
  assert.equal(scorePercent(0.5), 0.5);
  assert.equal(confidencePercent(73), null);
  for (const value of [NaN, Infinity, -1, "0.8", null])
    assert.equal(confidencePercent(value), null);
});

test("freshness expires without needing another network response", () => {
  assert.equal(evidenceFresh(iso(), now, 15_000), true);
  assert.equal(evidenceFresh(iso(), now + 15_001, 15_000), false);
  for (const timestamp of ["2026-09-01T12:00:00", "invalid", iso(10_000)]) {
    assert.equal(evidenceFresh(timestamp, now, 15_000), false);
  }
  assert.equal(evidenceFresh(iso(), now, NaN), false);
  assert.equal(evidenceFresh(iso(), now, 15_000, iso()), false);
});

test("the selected decision owns its confidence, timestamp and evidence", () => {
  const result = project({
    rows: [
      admission({ direction: "short", action: "WAIT", confidence: 0.99, event_ts: iso(-500) }),
      admission(),
    ],
  });
  assert.equal(result.state, "ENTER_LONG");
  assert.equal(result.confidence, 73);
  assert.equal(result.observedAt, now - 2_000);
  assert.equal(result.admission.direction, "long");
});

test("market safety cannot borrow directional confidence or factors", () => {
  const result = project({ safety: safety({ verdict: "VETO" }) });
  assert.equal(result.state, "VETO");
  assert.equal(result.confidence, null);
  assert.equal(result.admission, null);
  assert.equal(result.observedAt, now - 3_000);
  assert.equal(result.source, "MARKET_SAFETY");
  assert.equal(result.triggers.length, 1);
});

test("market WAIT is displayed as WAIT using the state observation time", () => {
  const result = project({
    safety: safety({ market_state: "WAIT", verdict: "VETO", observed_verdict: "CLEAN" }),
  });
  assert.equal(result.state, "WAIT");
  assert.equal(result.confidence, null);
  assert.equal(result.observedAt, now - 1_000);
  assert.equal(result.triggers[0], "Re-evaluate on the next fresh Market Safety snapshot.");
});

test("safety gates are observable even when no admission has been published", () => {
  assert.equal(project({ rows: [], safety: safety({ verdict: "VETO" }) }).state, "VETO");
  const unavailable = project({ rows: [] });
  assert.equal(unavailable.state, "UNAVAILABLE");
  assert.equal(unavailable.triggers[0], "Re-evaluate on the next fresh Trade Admission snapshot.");
});

test("every fail-closed unavailable projection publishes a next reevaluation trigger", () => {
  const noMarket = project({ marketLive: false });
  assert.equal(noMarket.state, "UNAVAILABLE");
  assert.equal(noMarket.triggers.length, 1);
  assert.match(noMarket.triggers[0], /fresh market quote/i);

  const conflict = project({
    rows: [admission(), admission({ direction: "short", action: "ENTER_SHORT" })],
  });
  assert.equal(conflict.state, "UNAVAILABLE");
  assert.equal(conflict.conflict, true);
  assert.match(conflict.triggers[0], /supersedes the conflict/i);
});

test("directional WAIT without a provider trigger gets a deterministic fallback trigger", () => {
  const result = project({ rows: [admission({ action: "WAIT", reevaluate_when: [] })] });
  assert.equal(result.state, "WAIT");
  assert.equal(result.triggers[0], "Re-evaluate on the next fresh Trade Admission snapshot.");
});

test("stale, missing, mismatched and conflicting evidence never grants entry", () => {
  for (const changes of [
    { marketLive: false },
    { safetyTrusted: false },
    { safety: safety({ event_ts: iso(-16_000) }) },
    { safety: safety({ symbol: "ETH" }) },
    { safety: safety({ market_state: undefined }) },
    { rows: [admission({ event_ts: iso(-21_000) })] },
    { rows: [admission({ event_ts: iso(5_000) })] },
    { rows: [admission(), admission({ direction: "short", action: "ENTER_SHORT" })] },
  ])
    assert.equal(project(changes).state, "UNAVAILABLE");
  assert.equal(
    project({ rows: [admission(), admission({ direction: "short", action: "ENTER_SHORT" })] })
      .conflict,
    true,
  );
});

test("candidate action is not admission; invalid entry contracts are refused", () => {
  assert.equal(
    project({ rows: [admission({ action: "WAIT", candidate_action: "ENTER_LONG" })] }).state,
    "WAIT",
  );
  for (const changes of [
    { expires_at: undefined },
    { expires_at: iso(-1) },
    { confidence: NaN },
    { evidence_coverage: 101 },
    { action: "ENTER_SHORT" },
    { hard_vetoes: ["BLOCK"] },
    { review_reasons: ["REVIEW"] },
    { factors: { liquidity: Infinity } },
  ])
    assert.equal(trustedAdmission(admission(changes), now), false);
});

test("the newest direction row wins regardless of API ordering, even when it is invalid", () => {
  const newer = admission({ event_ts: iso(-500), expires_at: iso(-100), action: "VETO" });
  assert.equal(project({ rows: [newer, admission()] }).state, "UNAVAILABLE");
  assert.equal(project({ rows: [admission(), newer] }).state, "UNAVAILABLE");
  const rows = latestByKey(
    [{ id: "__proto__", at: iso() }],
    (r) => r.id,
    (r) => r.at,
  );
  assert.equal(rows["__proto__"].id, "__proto__");
});

test("an asset cannot borrow another asset's quote freshness", () => {
  const market = {
    symbol: "ETH",
    price: 2000,
    provenance: { source: "HYPERLIQUID", observedAt: now, priceObservedAt: now - 30_000 },
  };
  assert.equal(marketEvidenceFresh(market, "LIVE", now), false);
  market.provenance.priceObservedAt = now;
  assert.equal(marketEvidenceFresh(market, "LIVE", now), true);
  market.provenance.observedAt = now - 46_000;
  assert.equal(marketEvidenceFresh(market, "LIVE", now), false);
});

test("pulse records engine changes and ignores quote ticks, replay and unavailable state", () => {
  const first = project();
  const events = appendDecisionEvent([], first);
  assert.equal(events.length, 1);
  assert.equal(appendDecisionEvent(events, first), events);
  const same = project({ rows: [admission({ event_ts: iso(-1_000) })] });
  assert.equal(appendDecisionEvent(events, same), events);
  assert.equal(appendDecisionEvent(events, project({ marketLive: false })), events);
  const changed = project({ rows: [admission({ event_ts: iso(-1_000), action: "WAIT" })] });
  const next = appendDecisionEvent(events, changed);
  assert.equal(next.length, 2);
  assert.notEqual(next[0].id, next[1].id);
  assert.equal(appendDecisionEvent(next, first), next);
});

test("session history is scoped by asset, timestamp and valid value", () => {
  const events = appendDecisionEvent([], project());
  assert.equal(readSessionEvents(events, "ETH", now).length, 0);
  assert.equal(readSessionEvents([{ ...events[0], confidence: Infinity }], "BTC", now).length, 0);
  assert.equal(
    readSessionEvents([{ ...events[0], observedAt: iso(10_000) }], "BTC", now).length,
    0,
  );
  assert.deepEqual(readSessionEvents(events, "BTC", now), events);
});

test("global asset identities preserve FX and match unique catalogue entries", () => {
  assert.equal(normalizeAssetSymbol("EUR/USD"), "EURUSD");
  assert.equal(normalizeAssetSymbol("BTC/USDT"), "BTC");
  assert.equal(new Set(ASSET_CATALOG.map((asset) => asset.symbol)).size, ASSET_CATALOG.length);
  assert.ok(ASSET_CATALOG.some((asset) => asset.symbol === "TSLA"));
});
