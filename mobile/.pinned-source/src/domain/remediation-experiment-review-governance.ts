export type PromotionReviewEvidence = {
  experimentState: "DRAFT" | "RUNNING" | "PAUSED" | "STOPPED" | "COMPLETED";
  integrityState: string;
  guardrailState: string | null;
  comparisonStatus: string | null;
  champion30dOutcomes: number;
  challenger30dOutcomes: number;
  minCasesBeforeReview: number;
};

export function isPromotionReviewEligible(evidence: PromotionReviewEvidence): boolean {
  return (
    (evidence.experimentState === "PAUSED" || evidence.experimentState === "COMPLETED") &&
    evidence.integrityState === "CLEAN" &&
    evidence.guardrailState === "REVIEW_READY" &&
    evidence.comparisonStatus === "PROMOTION_REVIEW" &&
    evidence.champion30dOutcomes >= evidence.minCasesBeforeReview &&
    evidence.challenger30dOutcomes >= evidence.minCasesBeforeReview
  );
}

export function satisfiesTwoPersonAdminRule(requestedBy: string | null | undefined, approvedBy: string | null | undefined): boolean {
  return Boolean(requestedBy && approvedBy && requestedBy !== approvedBy);
}

export function signedReviewMayAutoPromote(): false {
  return false;
}

export function promotionRequestMayAutoExecute(): false {
  return false;
}
