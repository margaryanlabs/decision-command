from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
from typing import Literal, Sequence

SequentialState = Literal["PASS", "CONTINUE", "INVALID", "EXHAUSTED"]


@dataclass(frozen=True)
class SequentialExperimentPlan:
    experiment_id: str
    planned_sample_looks: tuple[int, ...]
    family_alpha: Decimal = Decimal("0.05")
    min_effect_bps: Decimal = Decimal("0.50")
    min_samples_for_decision: int = 30

    def registration_hash(self) -> str:
        payload = "|".join(
            [
                self.experiment_id,
                ",".join(str(x) for x in self.planned_sample_looks),
                str(self.family_alpha),
                str(self.min_effect_bps),
                str(self.min_samples_for_decision),
            ]
        )
        return sha256(payload.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class SequentialLook:
    sample_size: int
    p_value: Decimal
    effect_bps: Decimal


@dataclass(frozen=True)
class SequentialTestingAssessment:
    state: SequentialState
    current_look_index: int
    total_planned_looks: int
    per_look_alpha: Decimal
    alpha_spent_if_stopped: Decimal
    early_stop: bool
    registration_hash: str
    reason: str


def _validate_plan(plan: SequentialExperimentPlan) -> str | None:
    looks = plan.planned_sample_looks
    if not looks:
        return "sequential experiment must preregister at least one sample look"
    if any(x <= 0 for x in looks) or tuple(sorted(set(looks))) != looks:
        return "planned sample looks must be positive, unique and strictly increasing"
    if not (Decimal("0") < plan.family_alpha < Decimal("1")):
        return "family alpha must be between zero and one"
    if plan.min_samples_for_decision <= 0:
        return "minimum decision sample must be positive"
    return None


def assess_sequential_testing(
    plan: SequentialExperimentPlan,
    observed_looks: Sequence[SequentialLook],
    *,
    supplied_registration_hash: str | None = None,
) -> SequentialTestingAssessment:
    """Fail-closed sequential testing guard using preregistered looks and Bonferroni alpha spending.

    The fixed per-look alpha controls family-wise type-I error across optional looks by the
    union bound. Observations must contain every scheduled look up to the current point;
    unscheduled peeks, skipped prior looks, modified plans and post-hoc stopping are invalid.
    """
    error = _validate_plan(plan)
    registration_hash = plan.registration_hash()
    total_looks = len(plan.planned_sample_looks)
    per_look_alpha = plan.family_alpha / Decimal(total_looks)
    if error:
        return SequentialTestingAssessment(
            "INVALID", 0, total_looks, per_look_alpha, Decimal("0"), False,
            registration_hash, error,
        )
    if supplied_registration_hash is not None and supplied_registration_hash != registration_hash:
        return SequentialTestingAssessment(
            "INVALID", 0, total_looks, per_look_alpha, Decimal("0"), False,
            registration_hash, "sequential plan changed after preregistration",
        )
    if not observed_looks:
        return SequentialTestingAssessment(
            "CONTINUE", 0, total_looks, per_look_alpha, Decimal("0"), False,
            registration_hash, "no preregistered look has been reached yet",
        )

    expected_prefix = plan.planned_sample_looks[: len(observed_looks)]
    observed_samples = tuple(x.sample_size for x in observed_looks)
    if len(observed_looks) > total_looks or observed_samples != expected_prefix:
        return SequentialTestingAssessment(
            "INVALID", len(observed_looks), total_looks, per_look_alpha,
            per_look_alpha * Decimal(min(len(observed_looks), total_looks)), False,
            registration_hash,
            "observed looks do not exactly match the preregistered prefix; optional peeking or skipped looks detected",
        )

    for look in observed_looks:
        if not (Decimal("0") <= look.p_value <= Decimal("1")):
            return SequentialTestingAssessment(
                "INVALID", len(observed_looks), total_looks, per_look_alpha,
                per_look_alpha * Decimal(len(observed_looks)), False,
                registration_hash, "p-values must be between zero and one",
            )

    current_index = len(observed_looks)
    current = observed_looks[-1]
    alpha_spent = per_look_alpha * Decimal(current_index)
    evidence_passes = (
        current.sample_size >= plan.min_samples_for_decision
        and current.effect_bps >= plan.min_effect_bps
        and current.p_value <= per_look_alpha
    )
    if evidence_passes:
        return SequentialTestingAssessment(
            "PASS", current_index, total_looks, per_look_alpha, alpha_spent,
            current_index < total_looks, registration_hash,
            "effect crossed the preregistered sequential boundary at a scheduled look",
        )

    if current_index >= total_looks:
        return SequentialTestingAssessment(
            "EXHAUSTED", current_index, total_looks, per_look_alpha, alpha_spent,
            False, registration_hash,
            "all preregistered looks were consumed without crossing the sequential evidence boundary",
        )

    return SequentialTestingAssessment(
        "CONTINUE", current_index, total_looks, per_look_alpha, alpha_spent,
        False, registration_hash,
        "scheduled look did not cross the sequential boundary; experiment must continue to the next preregistered look",
    )
