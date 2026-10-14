import test from "node:test";
import assert from "node:assert/strict";
import { buildVetoPublicReadout } from "../src/domain/veto-public-readout.ts";

const NOW = Date.parse("2026-10-14T13:34:30Z");
const at = (delta=0) => new Date(NOW+delta).toISOString();
const sample = () => ({
  heartbeats: [{ status: "HEALTHY", heartbeat_at: at(-2000), privateToken: "DO_NOT_LEAK" }],
  states: [{ symbol: "BTC", event_ts: at(-2000), market_state: "READY", data_quality_score: 93, data_quality_status: "GOOD" }],
  safety: [{ symbol: "BTC", event_ts: at(-2000), verdict: "CLEAN", safety_score: 94, secret: "HIDE_ME" }],
  admissions: [
    { symbol: "BTC", direction: "long", event_ts: at(-2000), expires_at: at(6000),
      action: "WAIT", confidence: 0.49, evidence_coverage: 85.7, score: 71,
      model_version: "test-1", hard_vetoes: ["NO_EDGE"], review_reasons: [] },
    { symbol: "BTC", direction: "short", event_ts: at(-2000), expires_at: at(6000),
      action: "WAIT", confidence: 0.49, evidence_coverage: 85.7, score: 71,
      model_version: "test-1", hard_vetoes: [], review_reasons: [] },
  ],
});

test("source-backed VETO readout includes independent timestamps and safe public model actions", () => {
  const result = buildVetoPublicReadout("BTC", sample(), NOW);
  assert.equal(result?.sourceVerified, true);
  assert.equal(result?.status, "RECENT_PUBLIC_MODEL_EVIDENCE");
  assert.equal(result?.marketState.label, "READY");
  assert.equal(result?.publishedModelAdmissions.length, 2);
  assert.equal(result?.publishedModelAdmissions[0]?.publishedAction, "WAIT");
  assert.equal(result?.authorizesTrade, false);
  assert.equal(result?.verifiedLiveTradeDecisionAvailable, false);
  assert.equal(result?.liveExchangeQuoteVerified, false);
  assert.doesNotMatch(JSON.stringify(result), /DO_NOT_LEAK|HIDE_ME/);
});

test("stale heartbeat, state, and safety never promote a trade admission", () => {
  for (const key of ["heartbeats", "states", "safety"]) {
    const input = sample();
    if (key === "heartbeats") input.heartbeats[0].heartbeat_at = at(-120000);
    if (key === "states") input.states[0].event_ts = at(-30000);
    if (key === "safety") input.safety[0].event_ts = at(-30000);
    const result = buildVetoPublicReadout("BTC", input, NOW);
    assert.equal(result?.sourceVerified, false);
    assert.equal(result?.publishedModelAdmissions.length, 0);
  }
});

test("admissions expire independently and never imply verified live trade", () => {
  const input = sample();
  input.admissions.forEach(row => row.expires_at = at(-10));
  const result = buildVetoPublicReadout("BTC", input, NOW);
  assert.equal(result?.sourceVerified, true);
  assert.equal(result?.publishedModelAdmissions.length, 0);
  assert.equal(result?.reason, "NO_FRESH_PUBLISHED_ADMISSION");
});

test("market state, safety and action direction veto unverified directional admissions", () => {
  const input = sample();
  input.states[0].market_state = "WAIT";
  input.admissions[0].action = "ENTER_LONG";
  input.admissions[0].hard_vetoes = [];
  const result = buildVetoPublicReadout("BTC", input, NOW);
  assert.equal(result?.publishedModelAdmissions[0]?.publishedAction, null);
  assert.equal(result?.publishedModelAdmissions[0]?.suppressedDirectionalAction, true);
  assert.equal(result?.authorizesTrade, false);
});

test("invalid symbols and unsupported quality fail closed", () => {
  assert.equal(buildVetoPublicReadout("../../admin", sample(), NOW), null);
  const input = sample();
  input.states[0].data_quality_score = 101;
  const result = buildVetoPublicReadout("BTC", input, NOW);
  assert.equal(result?.sourceVerified, false);
  assert.equal(result?.marketState.label, null);
});
