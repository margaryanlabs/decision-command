from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class ProbationInputs:
    baseline_cases: int
    baseline_effectiveness_rate: float | None
    baseline_regression_rate: float | None
    baseline_median_recovery_hours: float | None
    observed_cases: int
    observed_effectiveness_rate: float | None
    observed_regression_rate: float | None
    observed_median_recovery_hours: float | None
    min_cases: int
    watch_effectiveness_drop: float = 0.08
    rollback_effectiveness_drop: float = 0.15
    watch_regression_increase: float = 0.05
    rollback_regression_increase: float = 0.10
    watch_recovery_slowdown_hours: float = 24.0


@dataclass(frozen=True, slots=True)
class ProbationAssessment:
    state: str
    evidence_complete: bool
    effectiveness_delta: float | None
    regression_delta: float | None
    recovery_hours_delta: float | None
    reasons: tuple[str, ...]
    methodology_version: str = "post-promotion-probation-v1"


def assess_post_promotion_probation(inputs: ProbationInputs) -> ProbationAssessment:
    reasons: list[str] = []
    effectiveness_delta = (
        None
        if inputs.baseline_effectiveness_rate is None or inputs.observed_effectiveness_rate is None
        else inputs.observed_effectiveness_rate - inputs.baseline_effectiveness_rate
    )
    regression_delta = (
        None
        if inputs.baseline_regression_rate is None or inputs.observed_regression_rate is None
        else inputs.observed_regression_rate - inputs.baseline_regression_rate
    )
    recovery_delta = (
        None
        if inputs.baseline_median_recovery_hours is None or inputs.observed_median_recovery_hours is None
        else inputs.observed_median_recovery_hours - inputs.baseline_median_recovery_hours
    )

    evidence_complete = (
        inputs.baseline_cases >= inputs.min_cases
        and inputs.observed_cases >= inputs.min_cases
        and effectiveness_delta is not None
        and regression_delta is not None
    )
    if not evidence_complete:
        if inputs.baseline_cases < inputs.min_cases:
            reasons.append(f"baseline sample {inputs.baseline_cases} < required {inputs.min_cases}")
        if inputs.observed_cases < inputs.min_cases:
            reasons.append(f"post-promotion sample {inputs.observed_cases} < required {inputs.min_cases}")
        if effectiveness_delta is None:
            reasons.append("effectiveness comparison is unavailable")
        if regression_delta is None:
            reasons.append("regression comparison is unavailable")
        return ProbationAssessment(
            state="PENDING_EVIDENCE",
            evidence_complete=False,
            effectiveness_delta=effectiveness_delta,
            regression_delta=regression_delta,
            recovery_hours_delta=recovery_delta,
            reasons=tuple(reasons),
        )

    rollback_reasons: list[str] = []
    if effectiveness_delta <= -inputs.rollback_effectiveness_drop:
        rollback_reasons.append(
            f"effectiveness deteriorated by {abs(effectiveness_delta):.3f}, beyond rollback threshold"
        )
    if regression_delta >= inputs.rollback_regression_increase:
        rollback_reasons.append(
            f"regression increased by {regression_delta:.3f}, beyond rollback threshold"
        )
    if recovery_delta is not None and recovery_delta >= inputs.watch_recovery_slowdown_hours * 2:
        rollback_reasons.append(
            f"median recovery slowed by {recovery_delta:.1f}h, beyond severe threshold"
        )
    if rollback_reasons:
        return ProbationAssessment(
            state="ROLLBACK_REVIEW",
            evidence_complete=True,
            effectiveness_delta=effectiveness_delta,
            regression_delta=regression_delta,
            recovery_hours_delta=recovery_delta,
            reasons=tuple(rollback_reasons),
        )

    watch_reasons: list[str] = []
    if effectiveness_delta <= -inputs.watch_effectiveness_drop:
        watch_reasons.append(
            f"effectiveness deteriorated by {abs(effectiveness_delta):.3f}, beyond watch threshold"
        )
    if regression_delta >= inputs.watch_regression_increase:
        watch_reasons.append(
            f"regression increased by {regression_delta:.3f}, beyond watch threshold"
        )
    if recovery_delta is not None and recovery_delta >= inputs.watch_recovery_slowdown_hours:
        watch_reasons.append(
            f"median recovery slowed by {recovery_delta:.1f}h, beyond watch threshold"
        )
    if watch_reasons:
        return ProbationAssessment(
            state="WATCH",
            evidence_complete=True,
            effectiveness_delta=effectiveness_delta,
            regression_delta=regression_delta,
            recovery_hours_delta=recovery_delta,
            reasons=tuple(watch_reasons),
        )

    reasons.append("new champion remains within frozen baseline guardrails")
    return ProbationAssessment(
        state="ON_TRACK",
        evidence_complete=True,
        effectiveness_delta=effectiveness_delta,
        regression_delta=regression_delta,
        recovery_hours_delta=recovery_delta,
        reasons=tuple(reasons),
    )
