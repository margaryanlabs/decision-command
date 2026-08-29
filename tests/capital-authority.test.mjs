import assert from "node:assert/strict";
import test from "node:test";

import {
  capitalAuthorityReason,
  eligibleForOfficialProofCapitalEvidence,
  isSimulatedCapital,
  resolveCapitalAuthority,
  satisfiesObservedEquityGate,
} from "../src/domain/capital-authority.ts";

test("observed venue capital always outranks paper displays", () => {
  const authority = resolveCapitalAuthority({ observedAccountCount: 1, hasServerPaper: true, hasLocalPaper: true });
  assert.equal(authority, "OBSERVED");
  assert.equal(satisfiesObservedEquityGate(authority), true);
  assert.equal(eligibleForOfficialProofCapitalEvidence(authority), true);
  assert.equal(isSimulatedCapital(authority), false);
});

test("server paper capital remains simulated and cannot satisfy observed gates", () => {
  const authority = resolveCapitalAuthority({ observedAccountCount: 0, hasServerPaper: true, hasLocalPaper: true });
  assert.equal(authority, "PAPER_SERVER");
  assert.equal(satisfiesObservedEquityGate(authority), false);
  assert.equal(eligibleForOfficialProofCapitalEvidence(authority), false);
  assert.equal(isSimulatedCapital(authority), true);
  assert.equal(capitalAuthorityReason(authority), "SERVER_PAPER_CAPITAL_SIMULATED");
});

test("local paper is fallback only and never becomes observed equity", () => {
  const authority = resolveCapitalAuthority({ observedAccountCount: 0, hasServerPaper: false, hasLocalPaper: true });
  assert.equal(authority, "PAPER_LOCAL");
  assert.equal(satisfiesObservedEquityGate(authority), false);
  assert.equal(eligibleForOfficialProofCapitalEvidence(authority), false);
});

test("missing capital remains explicitly unobserved", () => {
  const authority = resolveCapitalAuthority({ observedAccountCount: 0, hasServerPaper: false, hasLocalPaper: false });
  assert.equal(authority, "NONE");
  assert.equal(satisfiesObservedEquityGate(authority), false);
  assert.equal(capitalAuthorityReason(authority), "NO_CAPITAL_OBSERVED");
});
