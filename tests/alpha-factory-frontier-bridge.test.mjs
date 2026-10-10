import assert from "node:assert/strict";
import test from "node:test";
import { importFrontierScientificCycle } from "../src/lib/alpha-factory-frontier-bridge.ts";

function fixture() {
  return {
    identity: { orchestrator: "financial-frontier-bounded-discovery-v0.2", source: "PUBLIC_RESEARCH_ARCHIVE" },
    cycle_id: "a".repeat(64),
    scientific_authority: "RESEARCH_ONLY",
    production_decision: "BLOCKED",
    discoveries: [],
    proposed_next_question: {
      candidate_id: "b".repeat(64),
      parent_hypothesis_id: "FF-E1A-20261010",
      question: "Does a locked conditional volatility hypothesis survive independent validation?",
      required_next_evidence: "Acquire prospective evidence from a different instrument.",
      falsification: "Reject if the effect disappears outside the original sample.",
      status: "PROPOSED_UNVERIFIED_NOT_EXECUTABLE",
      approval_required: true,
      no_trade_authority: true,
    },
  };
}
test("research lab proposal remains a review-only, non-executable candidate", () => {
  const result = importFrontierScientificCycle(fixture());
  assert.equal(result.state, "UNVERIFIED_LOCAL_PROPOSAL");
  assert.equal(result.tradeAuthority, "NONE");
  assert.equal(result.candidateId, "b".repeat(64));
  assert.equal(result.parentHypothesis, "FF-E1A-20261010");
  assert.ok(!Object.hasOwn(result,"strategyCode"));
  assert.ok(!Object.hasOwn(result,"executionPermission"));
});
test("no forged discovery or relaxed authority can cross lab boundary", () => {
  const cases = [
    { scientific_authority: "EXECUTION" },
    { production_decision: "ALLOW" },
    { discoveries: [{ claim: "guaranteed alpha" }] },
    { proposed_next_question: { ...fixture().proposed_next_question, approval_required: false } },
    { proposed_next_question: { ...fixture().proposed_next_question, no_trade_authority: false } },
    { identity: { orchestrator: "unknown" } },
    { cycle_id: "not-a-sha" },
  ];
  for (const change of cases) {
    const candidate = { ...fixture(), ...change };
    assert.throws(() => importFrontierScientificCycle(candidate));
  }
});
test("non-object and malformed scientific payloads fail closed", () => {
  assert.throws(() => importFrontierScientificCycle(null));
  assert.throws(() => importFrontierScientificCycle([]));
  assert.throws(() => importFrontierScientificCycle({}));
  const invalid = fixture();
  invalid.proposed_next_question.question = " ";
  assert.throws(() => importFrontierScientificCycle(invalid), /question/i);
});
