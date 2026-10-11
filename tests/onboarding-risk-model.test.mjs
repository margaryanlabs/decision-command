import assert from "node:assert/strict";
import test from "node:test";
import { calculateTrainingFirewall } from "../src/lib/onboarding-risk-model.ts";

test("training firewall defaults to WAIT when sample evidence is missing", () => {
  assert.equal(calculateTrainingFirewall(3000, false).verdict, "WAIT");
  assert.equal(calculateTrainingFirewall(7000, false).verdict, "WAIT");
});

test("sample high position size is vetoed despite manual evidence claim", () => {
  const r = calculateTrainingFirewall(7000, true);
  assert.equal(r.verdict, "VETO");
  assert.equal(r.estimatedLossUsd, 157.5);
  assert.equal(r.budget, 100);
});

test("a small validated sample becomes REVIEW and never 'EXECUTE' or real trade permission", () => {
  const r = calculateTrainingFirewall(3000, true);
  assert.equal(r.verdict, "REVIEW");
  assert.equal(r.estimatedLossUsd, 67.5);
  assert.equal(r.equity, 10000);
  assert.equal(r.stopPct, 2);
  assert.equal(r.frictionPct, .25);
});

test("input tampering and non-finite values fail closed rather than emit live advice", () => {
  for (const usd of [0,-100,10100,Infinity,-Infinity,NaN]) {
    const r = calculateTrainingFirewall(usd, true);
    assert.equal(r.verdict, "WAIT");
    assert.equal(r.estimatedLossUsd, 0);
  }
});

test("budget boundary is REVIEW; any real modeled overshoot is VETO", () => {
  assert.equal(calculateTrainingFirewall(4000, true).verdict, "REVIEW");
  assert.equal(calculateTrainingFirewall(4500, true).verdict, "VETO");
});
