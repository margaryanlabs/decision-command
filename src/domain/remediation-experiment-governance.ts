export type ExperimentExposureLike = {
  assigned_arm: "CHAMPION" | "CHALLENGER";
  acknowledged: boolean;
  experiment_state: "DRAFT" | "RUNNING" | "PAUSED" | "STOPPED" | "COMPLETED";
  latest_guardrail: null | { state: string };
};

export function requiresExperimentAcknowledgement(exposure: ExperimentExposureLike | null | undefined): boolean {
  return Boolean(exposure?.assigned_arm === "CHALLENGER" && !exposure.acknowledged);
}

export function experimentRequiresOperatorReview(exposure: ExperimentExposureLike | null | undefined): boolean {
  if (!exposure) return false;
  return (
    exposure.experiment_state === "PAUSED" ||
    exposure.experiment_state === "STOPPED" ||
    exposure.latest_guardrail?.state === "PAUSE_REQUIRED"
  );
}

export function experimentMayAutoMutateCase(): false {
  return false;
}

export function experimentHasPromotionAuthority(): false {
  return false;
}
