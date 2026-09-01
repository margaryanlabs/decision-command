import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateDecisionBaseline,
  reconcileDecisionMemory,
} from "../src/domain/decision-memory.ts";

const record = (changes = {}) => ({
  id: "decision-1",
  createdAt: 1000,
  symbol: "BTC",
  side: "LONG",
  verdict: "VETO",
  reasons: [],
  evidence: [],
  outcome: "OPEN",
  ...changes,
});
const event = (changes = {}) => ({
  id: "fill-1",
  venue: "HYPERLIQUID",
  type: "FILL",
  symbol: "BTC",
  side: "SELL",
  at: 2000,
  realizedPnlUsd: 10,
  feeUsd: 1,
  fundingUsd: 0,
  source: "ACCOUNT_FILL",
  decisionId: "decision-1",
  positionSide: "LONG",
  positionEffect: "CLOSE",
  ...changes,
});

test("an unrelated trade on the same symbol does not resolve any decision", () => {
  const decisions = [record(), record({ id: "decision-2" })];
  const result = reconcileDecisionMemory(decisions, [event({ decisionId: undefined })]);
  assert.deepEqual(result, decisions);
  assert.equal(calculateDecisionBaseline(result).resolvedDecisions, 0);
});

test("one fill resolves only its explicitly linked decision", () => {
  const result = reconcileDecisionMemory([record(), record({ id: "decision-2" })], [event()]);
  assert.equal(result[0].outcome, "WIN");
  assert.equal(result[1].outcome, "OPEN");
  assert.equal(calculateDecisionBaseline(result).netRealizedPnlUsd, 9);
});

test("direction mismatch and nonfinite money never become outcomes", () => {
  for (const change of [
    { positionSide: "SHORT" },
    { realizedPnlUsd: NaN },
    { feeUsd: Infinity },
    { at: 500 },
  ]) {
    assert.equal(reconcileDecisionMemory([record()], [event(change)])[0].outcome, "OPEN");
  }
});

test("duplicate fills do not double realized PnL and conflicting duplicates are quarantined", () => {
  const once = reconcileDecisionMemory([record()], [event(), event()])[0];
  assert.equal(once.realizedPnlUsd, 10);
  assert.equal(once.feesUsd, 1);
  assert.equal(
    reconcileDecisionMemory([record()], [event(), event({ realizedPnlUsd: 999 })])[0].outcome,
    "OPEN",
  );
});

test("partial realized fills stay open and explicit flat closes are resolved", () => {
  assert.equal(
    reconcileDecisionMemory([record()], [event({ positionEffect: "REDUCE" })])[0].outcome,
    "OPEN",
  );
  assert.equal(
    reconcileDecisionMemory([record()], [event({ realizedPnlUsd: 0, feeUsd: 0 })])[0].outcome,
    "FLAT",
  );
});

test("missing evidence cannot produce a perfect VETO respect rate", () => {
  const baseline = calculateDecisionBaseline([record(), record({ id: "decision-2" })]);
  assert.equal(baseline.vetoRespectRate, undefined);
  assert.equal(baseline.overrideCount, 0);
});

test("legacy symbol-only outcomes cannot establish a verified personal baseline", () => {
  const records = Array.from({ length: 50 }, (_, i) =>
    record({
      id: String(i),
      outcome: "WIN",
      realizedPnlUsd: 100,
      executedAt: 2000,
      closedAt: 3000,
    }),
  );
  const baseline = calculateDecisionBaseline(records);
  assert.equal(baseline.resolvedDecisions, 0);
  assert.equal(baseline.overrideCount, 0);
  assert.equal(baseline.confidence, "INSUFFICIENT");
  assert.equal(baseline.netRealizedPnlUsd, undefined);
});
