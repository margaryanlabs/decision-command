import assert from "node:assert/strict";
import test from "node:test";
import { parseDecisionMemory } from "../src/domain/decision-memory-presentation.ts";

const now = Date.parse("2026-09-01T12:00:00Z");
const analogue = (rank, changes = {}) => ({
  state_id: `analogue:${rank.toString(16).padStart(20, "0")}`,
  rank,
  similarity: 0.82 - rank / 100,
  period: rank % 2 ? "2026-08-29" : "2026-08-30",
  signed_outcome_bps: rank % 2 ? 42 : -18,
  mfe_bps: 64,
  mae_bps: 21,
  observed_at: `2026-08-${27 + rank}T08:00:00Z`,
  outcome_horizon: "4h",
  calculation_version: "outcome-path-v2",
  lineage_reference: `sha256:${rank.toString(16).padStart(64, "0")}`,
  ...changes,
});
const memory = (changes = {}) => ({
  decision_id: "11111111-1111-1111-1111-111111111111",
  symbol: "BTC",
  observed_at: "2026-09-01T11:59:00Z",
  valid_until: "2026-09-01T12:09:00Z",
  decision: "VETO",
  direction: "LONG",
  trade_horizon: "4h",
  outcome_horizon: "4h",
  sample_size: 42,
  positive_outcome_share: 57.1,
  negative_outcome_share: 42.9,
  median_outcome_bps: 14,
  median_mfe_bps: 61,
  median_mae_bps: 24,
  expected_outcome_bps: 11,
  average_similarity: 0.79,
  confidence: "MODERATE",
  data_periods: ["2026-08-29", "2026-08-30"],
  analogues: [analogue(1), analogue(2), analogue(3)],
  similarity_methodology_version: "regime-similarity-v2",
  methodology_version: "veto-decision-memory-v1",
  semantic_scope: "DESCRIPTIVE_ONLY",
  source_reference: "decision:111|similarity:regime-similarity-v2|memory:veto-decision-memory-v1",
  grants_decision_authority: false,
  grants_risk_authority: false,
  grants_execution_authority: false,
  ...changes,
});

test("verified decision memory is accepted while its source decision is valid", () => {
  const parsed = parseDecisionMemory(memory(), "BTC", now);
  assert.ok(parsed);
  assert.equal(parsed.sample_size, 42);
  assert.equal(parsed.analogues.length, 3);
  assert.equal(parsed.trade_horizon, "4h");
  assert.equal(parsed.outcome_horizon, "4h");
  assert.equal(parsed.semantic_scope, "DESCRIPTIVE_ONLY");
});

test("semantic trade horizons map only to explicit measured outcome horizons", () => {
  const swingAnalogues = [1, 2, 3].map((rank) =>
    analogue(rank, { outcome_horizon: "24h" }),
  );
  assert.ok(
    parseDecisionMemory(
      memory({ trade_horizon: "swing", outcome_horizon: "24h", analogues: swingAnalogues }),
      "BTC",
      now,
    ),
  );
  assert.equal(
    parseDecisionMemory(
      memory({ trade_horizon: "swing", outcome_horizon: "4h" }),
      "BTC",
      now,
    ),
    null,
  );
});

test("memory disappears when its source decision expires", () => {
  assert.equal(
    parseDecisionMemory(memory({ valid_until: "2026-09-01T12:00:00Z" }), "BTC", now),
    null,
  );
});

test("memory can never grant decision, risk or execution authority", () => {
  for (const field of [
    "grants_decision_authority",
    "grants_risk_authority",
    "grants_execution_authority",
  ]) {
    assert.equal(parseDecisionMemory(memory({ [field]: true }), "BTC", now), null);
  }
});

test("thin, mismatched or untraceable analogue sets are rejected", () => {
  assert.equal(parseDecisionMemory(memory({ sample_size: 29 }), "BTC", now), null);
  assert.equal(parseDecisionMemory(memory({ data_periods: ["2026-08-30"] }), "BTC", now), null);
  assert.equal(
    parseDecisionMemory(memory({ analogues: [analogue(1), analogue(2)] }), "BTC", now),
    null,
  );
  assert.equal(
    parseDecisionMemory(memory({ analogues: [1, 2, 3, 4, 5, 6].map((rank) => analogue(rank)) }), "BTC", now),
    null,
  );
  assert.equal(
    parseDecisionMemory(
      memory({ analogues: [analogue(1), analogue(2), analogue(3, { lineage_reference: "" })] }),
      "BTC",
      now,
    ),
    null,
  );
  assert.equal(
    parseDecisionMemory(memory({ analogues: [analogue(1), analogue(2), analogue(3)] }), "ETH", now),
    null,
  );
});

test("raw internal analogue ids and lineage references are rejected", () => {
  assert.equal(
    parseDecisionMemory(
      memory({ analogues: [analogue(1, { state_id: "state-1" }), analogue(2), analogue(3)] }),
      "BTC",
      now,
    ),
    null,
  );
  assert.equal(
    parseDecisionMemory(
      memory({
        analogues: [
          analogue(1, { lineage_reference: "decision:state-1|outcome:4h|price:internal" }),
          analogue(2),
          analogue(3),
        ],
      }),
      "BTC",
      now,
    ),
    null,
  );
});

test("analogue rank, lineage and point-in-time invariants fail closed", () => {
  assert.equal(
    parseDecisionMemory(
      memory({ analogues: [analogue(1), analogue(2, { rank: 1 }), analogue(3)] }),
      "BTC",
      now,
    ),
    null,
  );
  assert.equal(
    parseDecisionMemory(
      memory({
        analogues: [
          analogue(1),
          analogue(2, { lineage_reference: analogue(1).lineage_reference }),
          analogue(3),
        ],
      }),
      "BTC",
      now,
    ),
    null,
  );
  assert.equal(
    parseDecisionMemory(
      memory({ analogues: [analogue(1), analogue(2), analogue(3, { observed_at: "2026-09-01T11:59:00Z" })] }),
      "BTC",
      now,
    ),
    null,
  );
});

test("observed positive and negative frequencies cannot exceed the sample", () => {
  assert.equal(
    parseDecisionMemory(
      memory({ positive_outcome_share: 60.1, negative_outcome_share: 40.0 }),
      "BTC",
      now,
    ),
    null,
  );
  assert.ok(
    parseDecisionMemory(
      memory({ positive_outcome_share: 50.0, negative_outcome_share: 45.0 }),
      "BTC",
      now,
    ),
  );
});

test("unknown memory, similarity and outcome methodologies fail closed", () => {
  assert.equal(
    parseDecisionMemory(memory({ methodology_version: "veto-decision-memory-v2" }), "BTC", now),
    null,
  );
  assert.equal(
    parseDecisionMemory(memory({ similarity_methodology_version: "regime-similarity-v3" }), "BTC", now),
    null,
  );
  assert.equal(
    parseDecisionMemory(
      memory({
        analogues: [
          analogue(1),
          analogue(2, { calculation_version: "outcome-path-v1" }),
          analogue(3),
        ],
      }),
      "BTC",
      now,
    ),
    null,
  );
});
