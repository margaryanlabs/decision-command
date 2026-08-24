from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable


class ThesisState(StrEnum):
    INTACT = "THESIS_INTACT"
    WEAKENING = "THESIS_WEAKENING"
    INVALIDATED = "THESIS_INVALIDATED"


class ThesisAction(StrEnum):
    HOLD = "HOLD"
    REDUCE = "REDUCE"
    EXIT = "EXIT"


@dataclass(frozen=True)
class ThesisCondition:
    key: str
    importance: Decimal
    hard_invalidation: bool = False

    def __post_init__(self) -> None:
        if not self.key.strip():
            raise ValueError("condition key is required")
        if self.importance <= 0:
            raise ValueError("importance must be positive")


@dataclass(frozen=True)
class ThesisDefinition:
    thesis_id: str
    decision_id: str
    conditions: tuple[ThesisCondition, ...]
    weakening_threshold: Decimal = Decimal("0.25")
    invalidation_threshold: Decimal = Decimal("0.50")

    def __post_init__(self) -> None:
        if not self.thesis_id.strip() or not self.decision_id.strip():
            raise ValueError("thesis_id and decision_id are required")
        if not self.conditions:
            raise ValueError("at least one thesis condition is required")
        keys = [row.key for row in self.conditions]
        if len(keys) != len(set(keys)):
            raise ValueError("thesis condition keys must be unique")
        if not Decimal("0") < self.weakening_threshold < self.invalidation_threshold <= Decimal("1"):
            raise ValueError("invalid thesis thresholds")


@dataclass(frozen=True)
class ThesisObservation:
    key: str
    satisfied: bool
    confidence: Decimal = Decimal("1")

    def __post_init__(self) -> None:
        if not Decimal("0") <= self.confidence <= Decimal("1"):
            raise ValueError("observation confidence must be within 0..1")


@dataclass(frozen=True)
class ThesisAssessment:
    thesis_id: str
    state: ThesisState
    action: ThesisAction
    failure_score: Decimal
    failed_conditions: tuple[str, ...]
    reason_codes: tuple[str, ...]


def assess_thesis(
    thesis: ThesisDefinition,
    observations: Iterable[ThesisObservation],
) -> ThesisAssessment:
    by_key = {row.key: row for row in observations}
    unknown = set(by_key) - {row.key for row in thesis.conditions}
    if unknown:
        raise ValueError(f"unknown thesis observations: {sorted(unknown)}")

    total_weight = sum((row.importance for row in thesis.conditions), Decimal("0"))
    failure_weight = Decimal("0")
    failed: list[str] = []
    reasons: list[str] = []
    hard_failure = False

    for condition in thesis.conditions:
        observation = by_key.get(condition.key)
        if observation is None:
            failure_weight += condition.importance
            failed.append(condition.key)
            reasons.append(f"MISSING:{condition.key}")
            if condition.hard_invalidation:
                hard_failure = True
            continue

        if observation.satisfied:
            continue

        weighted_failure = condition.importance * observation.confidence
        failure_weight += weighted_failure
        failed.append(condition.key)
        reasons.append(f"FAILED:{condition.key}")
        if condition.hard_invalidation and observation.confidence >= Decimal("0.50"):
            hard_failure = True

    score = failure_weight / total_weight

    if hard_failure or score >= thesis.invalidation_threshold:
        return ThesisAssessment(
            thesis.thesis_id,
            ThesisState.INVALIDATED,
            ThesisAction.EXIT,
            score,
            tuple(failed),
            tuple(reasons + (["HARD_INVALIDATION"] if hard_failure else ["FAILURE_SCORE_INVALIDATED"])),
        )

    if score >= thesis.weakening_threshold:
        return ThesisAssessment(
            thesis.thesis_id,
            ThesisState.WEAKENING,
            ThesisAction.REDUCE,
            score,
            tuple(failed),
            tuple(reasons + ["FAILURE_SCORE_WEAKENING"]),
        )

    return ThesisAssessment(
        thesis.thesis_id,
        ThesisState.INTACT,
        ThesisAction.HOLD,
        score,
        tuple(failed),
        tuple(reasons),
    )
