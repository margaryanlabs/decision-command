from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum
from math import fsum


REGIME_STABILITY_VERSION = "regime-stability-v1"


class RegimeStabilityState(StrEnum):
    CONFIRMED = "CONFIRMED"
    TRANSITION_CANDIDATE = "TRANSITION_CANDIDATE"
    AMBIGUOUS = "AMBIGUOUS"
    DATA_GAP = "DATA_GAP"


@dataclass(frozen=True, slots=True)
class RegimeObservation:
    observed_at: datetime
    primary_regime: str
    confidence: float
    probabilities: dict[str, float]
    model_version: str


@dataclass(frozen=True, slots=True)
class RegimeStabilityAssessment:
    state: RegimeStabilityState
    previous_primary: str | None
    current_primary: str
    top_probability: float
    runner_up_probability: float
    separation: float
    probability_l1_delta: float | None
    persistence_count: int
    reasons: tuple[str, ...]
    grants_regime_override_authority: bool = False
    grants_risk_authority: bool = False
    grants_execution_authority: bool = False
    methodology_version: str = REGIME_STABILITY_VERSION


def _utc(value: datetime) -> datetime:
    return value.astimezone(timezone.utc) if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _validate(observation: RegimeObservation) -> None:
    if not observation.primary_regime.strip():
        raise ValueError("primary regime is required")
    if not observation.model_version.strip():
        raise ValueError("model version is required")
    if not 0.0 <= float(observation.confidence) <= 100.0:
        raise ValueError("confidence must be within 0..100")
    if not observation.probabilities:
        raise ValueError("probabilities are required")
    if observation.primary_regime not in observation.probabilities:
        raise ValueError("primary regime must exist in probabilities")
    for name, raw in observation.probabilities.items():
        if not str(name).strip():
            raise ValueError("probability name is required")
        value = float(raw)
        if not 0.0 <= value <= 100.0:
            raise ValueError("probabilities must be within 0..100")


def assess_regime_stability(
    previous: RegimeObservation | None,
    current: RegimeObservation,
    *,
    previous_persistence_count: int = 0,
    minimum_confidence: float = 60.0,
    minimum_separation: float = 10.0,
    maximum_gap_seconds: float = 30.0,
) -> RegimeStabilityAssessment:
    """Describe temporal regime stability without changing the regime itself.

    This is governance evidence only. It intentionally has no method that can
    mutate the classifier, capital/risk policy, Bot Control, or execution state.
    """
    _validate(current)
    if previous is not None:
        _validate(previous)
    if previous_persistence_count < 0:
        raise ValueError("previous persistence count cannot be negative")
    if minimum_confidence < 0 or minimum_confidence > 100:
        raise ValueError("minimum confidence must be within 0..100")
    if minimum_separation < 0 or minimum_separation > 100:
        raise ValueError("minimum separation must be within 0..100")
    if maximum_gap_seconds <= 0:
        raise ValueError("maximum gap must be positive")

    ordered = sorted((float(value) for value in current.probabilities.values()), reverse=True)
    top = ordered[0]
    runner_up = ordered[1] if len(ordered) > 1 else 0.0
    separation = top - runner_up

    if previous is None:
        return RegimeStabilityAssessment(
            state=RegimeStabilityState.DATA_GAP,
            previous_primary=None,
            current_primary=current.primary_regime,
            top_probability=top,
            runner_up_probability=runner_up,
            separation=separation,
            probability_l1_delta=None,
            persistence_count=1,
            reasons=("NO_PRIOR_REGIME_OBSERVATION",),
        )

    previous_ts = _utc(previous.observed_at)
    current_ts = _utc(current.observed_at)
    gap_seconds = (current_ts - previous_ts).total_seconds()
    keys = set(previous.probabilities) | set(current.probabilities)
    l1_delta = fsum(
        abs(float(current.probabilities.get(key, 0.0)) - float(previous.probabilities.get(key, 0.0)))
        for key in keys
    )
    persistence = previous_persistence_count + 1 if previous.primary_regime == current.primary_regime else 1

    if gap_seconds <= 0 or gap_seconds > maximum_gap_seconds:
        return RegimeStabilityAssessment(
            state=RegimeStabilityState.DATA_GAP,
            previous_primary=previous.primary_regime,
            current_primary=current.primary_regime,
            top_probability=top,
            runner_up_probability=runner_up,
            separation=separation,
            probability_l1_delta=l1_delta,
            persistence_count=persistence,
            reasons=("REGIME_OBSERVATION_GAP",),
        )

    reasons: list[str] = []
    if float(current.confidence) < minimum_confidence:
        reasons.append("LOW_REGIME_CONFIDENCE")
    if separation < minimum_separation:
        reasons.append("LOW_TOP_REGIME_SEPARATION")
    if reasons:
        return RegimeStabilityAssessment(
            state=RegimeStabilityState.AMBIGUOUS,
            previous_primary=previous.primary_regime,
            current_primary=current.primary_regime,
            top_probability=top,
            runner_up_probability=runner_up,
            separation=separation,
            probability_l1_delta=l1_delta,
            persistence_count=persistence,
            reasons=tuple(reasons),
        )

    state = (
        RegimeStabilityState.CONFIRMED
        if previous.primary_regime == current.primary_regime
        else RegimeStabilityState.TRANSITION_CANDIDATE
    )
    return RegimeStabilityAssessment(
        state=state,
        previous_primary=previous.primary_regime,
        current_primary=current.primary_regime,
        top_probability=top,
        runner_up_probability=runner_up,
        separation=separation,
        probability_l1_delta=l1_delta,
        persistence_count=persistence,
        reasons=("PRIMARY_REGIME_PERSISTED",) if state is RegimeStabilityState.CONFIRMED else ("PRIMARY_REGIME_CHANGED",),
    )
