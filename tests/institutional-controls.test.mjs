import assert from "node:assert/strict";
import test from "node:test";

import { buildFactorExposureMap } from "../src/domain/factor-exposure.ts";
import { evaluateThesisContract } from "../src/domain/thesis-contract.ts";
import {
  effectiveExperimentArm,
  experimentAllowsChampionFallback,
  experimentHasPromotionAuthority,
  experimentMayAutoMutateCase,
  experimentRequiresOperatorReview,
  mayConfirmAppliedPlaybook,
  requiresAppliedPlaybookEvidence,
  requiresExperimentAcknowledgement,
} from "../src/domain/remediation-experiment-governance.ts";
import {
  isPromotionReviewEligible,
  promotionRequestMayAutoExecute,
  satisfiesTwoPersonAdminRule,
  signedReviewMayAutoPromote,
} from "../src/domain/remediation-experiment-review-governance.ts";
import {
  probationMayAutoPromoteAnotherPolicy,
  probationMayAutoRollback,
  probationRequiresHumanReview,
  rollbackMayBeRequested,
  rollbackTwoPersonRuleSatisfied,
} from "../src/domain/post-promotion-governance.ts";

test("thesis contract is fail-closed when market evidence is unobserved", () => {
  const contract = evaluateThesisContract({
    side: "LONG",
    entry: 100,
    stop: 96,
    thesis: "Spot demand confirms a breakout above the prior value area.",
    invalidation: "Close below 96 with negative spot participation.",
    marketObserved: false,
    admissionTrusted: false,
    healthyVenueCount: 0,
  });

  assert.equal(contract.state, "UNOBSERVED");
  assert.ok(contract.degradationPct > 0);
  assert.ok(contract.restoreWhen.includes("Fresh observed market context"));
});

test("thesis contract becomes intact only when every independent clause passes", () => {
  const contract = evaluateThesisContract({
    side: "SHORT",
    entry: 100,
    stop: 103,
    thesis: "Failed breakout and negative order flow support a mean reversion short.",
    invalidation: "Acceptance above 103 invalidates the failed-breakout structure.",
    marketObserved: true,
    safetyScore: 84,
    safetyVerdict: "CLEAN",
    admissionCoverage: 92,
    admissionTrusted: true,
    healthyVenueCount: 3,
  });

  assert.equal(contract.state, "INTACT");
  assert.equal(contract.degradationPct, 0);
  assert.equal(contract.observedCoveragePct, 100);
});

test("factor map exposes shared crypto and venue concentration without causal claims", () => {
  const map = buildFactorExposureMap([
    {
      venue: "hyperliquid",
      symbol: "BTC",
      side: "LONG",
      sizeBase: 1,
      notionalUsd: 100_000,
      entryPrice: 100_000,
      unrealizedPnlUsd: 0,
      leverage: 2,
    },
    {
      venue: "hyperliquid",
      symbol: "SOL",
      side: "LONG",
      sizeBase: 500,
      notionalUsd: 50_000,
      entryPrice: 100,
      unrealizedPnlUsd: 0,
      leverage: 2,
    },
  ]);

  assert.equal(map.method, "STATIC_POLICY_LOADINGS");
  assert.equal(map.confidence, "LIMITED");
  assert.equal(map.factors.find((factor) => factor.id === "CRYPTO_BETA")?.direction, "LONG");
  assert.equal(
    map.factors.find((factor) => factor.id === "VENUE_ACCESS")?.shareOfPortfolioGrossPct,
    100,
  );
});

test("challenger remediation requires explicit human acknowledgement", () => {
  const exposure = {
    assigned_arm: "CHALLENGER",
    acknowledged: false,
    forced_champion: false,
    application_confirmed: false,
    experiment_state: "RUNNING",
    latest_guardrail: { state: "WITHIN_GUARDRAILS" },
  };
  assert.equal(requiresExperimentAcknowledgement(exposure), true);
  assert.equal(requiresExperimentAcknowledgement({ ...exposure, acknowledged: true }), false);
  assert.equal(requiresExperimentAcknowledgement({ ...exposure, assigned_arm: "CHAMPION" }), false);
});

test("paused experiment or pause guardrail requires operator review", () => {
  const base = {
    assigned_arm: "CHALLENGER",
    acknowledged: true,
    forced_champion: false,
    application_confirmed: false,
    experiment_state: "RUNNING",
    latest_guardrail: { state: "WITHIN_GUARDRAILS" },
  };
  assert.equal(experimentRequiresOperatorReview(base), false);
  assert.equal(experimentRequiresOperatorReview({ ...base, experiment_state: "PAUSED" }), true);
  assert.equal(experimentRequiresOperatorReview({ ...base, latest_guardrail: { state: "PAUSE_REQUIRED" } }), true);
});

test("forced champion fallback is available only before application and under a safety condition", () => {
  const base = {
    assigned_arm: "CHALLENGER",
    acknowledged: false,
    forced_champion: false,
    application_confirmed: false,
    experiment_state: "RUNNING",
    latest_guardrail: { state: "WITHIN_GUARDRAILS" },
  };
  assert.equal(experimentAllowsChampionFallback(base), false);
  assert.equal(experimentAllowsChampionFallback({ ...base, experiment_state: "PAUSED" }), true);
  assert.equal(experimentAllowsChampionFallback({ ...base, latest_guardrail: { state: "PAUSE_REQUIRED" } }), true);
  assert.equal(experimentAllowsChampionFallback({ ...base, assigned_arm: "CHAMPION" }), false);
  assert.equal(experimentAllowsChampionFallback({ ...base, experiment_state: "PAUSED", forced_champion: true }), false);
  assert.equal(experimentAllowsChampionFallback({ ...base, experiment_state: "PAUSED", application_confirmed: true }), false);
});

test("forced champion preserves original assignment while changing the effective arm", () => {
  const exposure = {
    assigned_arm: "CHALLENGER",
    acknowledged: false,
    forced_champion: true,
    application_confirmed: false,
    experiment_state: "PAUSED",
    latest_guardrail: { state: "PAUSE_REQUIRED" },
  };
  assert.equal(effectiveExperimentArm(exposure), "CHAMPION");
  assert.equal(requiresExperimentAcknowledgement(exposure), false);
  assert.equal(exposure.assigned_arm, "CHALLENGER");
});

test("applied playbook evidence is gated by acknowledgement or forced champion safety action", () => {
  const challenger = {
    assigned_arm: "CHALLENGER",
    acknowledged: false,
    forced_champion: false,
    application_confirmed: false,
    experiment_state: "RUNNING",
    latest_guardrail: { state: "WITHIN_GUARDRAILS" },
  };
  assert.equal(requiresAppliedPlaybookEvidence(challenger), true);
  assert.equal(mayConfirmAppliedPlaybook(challenger), false);
  assert.equal(mayConfirmAppliedPlaybook({ ...challenger, acknowledged: true }), true);
  assert.equal(mayConfirmAppliedPlaybook({ ...challenger, forced_champion: true, experiment_state: "PAUSED" }), true);
  assert.equal(requiresAppliedPlaybookEvidence({ ...challenger, application_confirmed: true }), false);
  assert.equal(mayConfirmAppliedPlaybook({ ...challenger, acknowledged: true, application_confirmed: true }), false);
});

test("promotion review requires frozen mature clean evidence and a non-running experiment", () => {
  const ready = {
    experimentState: "PAUSED",
    integrityState: "CLEAN",
    guardrailState: "REVIEW_READY",
    comparisonStatus: "PROMOTION_REVIEW",
    champion30dOutcomes: 30,
    challenger30dOutcomes: 30,
    minCasesBeforeReview: 30,
  };
  assert.equal(isPromotionReviewEligible(ready), true);
  assert.equal(isPromotionReviewEligible({ ...ready, experimentState: "RUNNING" }), false);
  assert.equal(isPromotionReviewEligible({ ...ready, integrityState: "ATTRITION_RISK" }), false);
  assert.equal(isPromotionReviewEligible({ ...ready, challenger30dOutcomes: 29 }), false);
  assert.equal(isPromotionReviewEligible({ ...ready, comparisonStatus: "CONTINUE_SHADOW" }), false);
});

test("playbook promotion requires a different second administrator", () => {
  assert.equal(satisfiesTwoPersonAdminRule("admin-a", "admin-b"), true);
  assert.equal(satisfiesTwoPersonAdminRule("admin-a", "admin-a"), false);
  assert.equal(satisfiesTwoPersonAdminRule("admin-a", null), false);
});

test("formal review and promotion request never auto-change production policy", () => {
  assert.equal(signedReviewMayAutoPromote(), false);
  assert.equal(promotionRequestMayAutoExecute(), false);
  assert.equal(experimentMayAutoMutateCase(), false);
  assert.equal(experimentHasPromotionAuthority(), false);
});

test("post-promotion probation requires human review for watch and rollback states", () => {
  assert.equal(probationRequiresHumanReview({ status: "WATCH", rollback_review_allowed: false }), true);
  assert.equal(probationRequiresHumanReview({ status: "ROLLBACK_REVIEW", rollback_review_allowed: true }), true);
  assert.equal(probationRequiresHumanReview({ status: "ACTIVE", rollback_review_allowed: false }), false);
  assert.equal(probationRequiresHumanReview({ status: "COMPLETED", rollback_review_allowed: false }), false);
});

test("rollback request requires explicit rollback-review eligibility", () => {
  assert.equal(rollbackMayBeRequested({ status: "ROLLBACK_REVIEW", rollback_review_allowed: true }), true);
  assert.equal(rollbackMayBeRequested({ status: "ROLLBACK_REVIEW", rollback_review_allowed: false }), false);
  assert.equal(rollbackMayBeRequested({ status: "WATCH", rollback_review_allowed: true }), false);
});

test("playbook rollback requires two different administrators and never auto-executes", () => {
  assert.equal(rollbackTwoPersonRuleSatisfied("admin-a", "admin-b"), true);
  assert.equal(rollbackTwoPersonRuleSatisfied("admin-a", "admin-a"), false);
  assert.equal(rollbackTwoPersonRuleSatisfied("admin-a", null), false);
  assert.equal(probationMayAutoRollback(), false);
  assert.equal(probationMayAutoPromoteAnotherPolicy(), false);
});
