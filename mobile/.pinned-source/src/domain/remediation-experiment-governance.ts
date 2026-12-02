export type ExperimentExposureLike = {
  assigned_arm: "CHAMPION" | "CHALLENGER";
  acknowledged: boolean;
  forced_champion?: boolean;
  application_confirmed?: boolean;
  experiment_state: "DRAFT" | "RUNNING" | "PAUSED" | "STOPPED" | "COMPLETED";
  latest_guardrail: null | { state: string };
};

export function requiresExperimentAcknowledgement(exposure: ExperimentExposureLike | null | undefined): boolean {
  return Boolean(
    exposure?.assigned_arm === "CHALLENGER" &&
    !exposure.forced_champion &&
    !exposure.acknowledged,
  );
}

export function experimentRequiresOperatorReview(exposure: ExperimentExposureLike | null | undefined): boolean {
  if (!exposure) return false;
  return (
    exposure.experiment_state === "PAUSED" ||
    exposure.experiment_state === "STOPPED" ||
    exposure.latest_guardrail?.state === "PAUSE_REQUIRED"
  );
}

export function experimentAllowsChampionFallback(exposure: ExperimentExposureLike | null | undefined): boolean {
  return Boolean(
    exposure?.assigned_arm === "CHALLENGER" &&
    !exposure.forced_champion &&
    !exposure.application_confirmed &&
    experimentRequiresOperatorReview(exposure),
  );
}

export function requiresAppliedPlaybookEvidence(exposure: ExperimentExposureLike | null | undefined): boolean {
  return Boolean(exposure && !exposure.application_confirmed);
}

export function mayConfirmAppliedPlaybook(exposure: ExperimentExposureLike | null | undefined): boolean {
  if (!exposure || exposure.application_confirmed) return false;
  if (exposure.forced_champion) return true;
  if (exposure.assigned_arm === "CHAMPION") return true;
  return exposure.acknowledged;
}

export function effectiveExperimentArm(exposure: ExperimentExposureLike | null | undefined): "CHAMPION" | "CHALLENGER" | null {
  if (!exposure) return null;
  if (exposure.forced_champion) return "CHAMPION";
  return exposure.assigned_arm;
}

export function experimentMayAutoMutateCase(): false {
  return false;
}

export function experimentHasPromotionAuthority(): false {
  return false;
}
