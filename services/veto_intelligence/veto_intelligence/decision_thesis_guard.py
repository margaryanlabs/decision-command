from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from enum import StrEnum
from typing import Iterable, Mapping

DECISION_THESIS_GUARD_VERSION = "decision-thesis-guard-v1"
DEFAULT_MAX_OBSERVATION_AGE_SECONDS = 300


class ThesisConditionSeverity(StrEnum):
    REDUCE = "REDUCE"
    EXIT = "EXIT"


class ThesisGuardState(StrEnum):
    HOLD = "HOLD"
    REVIEW_REDUCE = "REVIEW_REDUCE"
    REVIEW_EXIT = "REVIEW_EXIT"
    DATA_GAP = "DATA_GAP"


@dataclass(frozen=True, slots=True)
class ThesisConditionDefinition:
    condition_id: str
    description: str
    severity: ThesisConditionSeverity = ThesisConditionSeverity.EXIT


@dataclass(frozen=True, slots=True)
class DecisionThesisDefinition:
    decision_id: str
    thesis_version: int
    conditions: tuple[ThesisConditionDefinition, ...]


@dataclass(frozen=True, slots=True)
class ThesisConditionObservation:
    condition_id: str
    holds: bool | None
    observed_at: datetime | None
    evidence_reference: str | None = None


@dataclass(frozen=True, slots=True)
class ThesisGuardAssessment:
    state: ThesisGuardState
    missing_condition_ids: tuple[str, ...]
    stale_condition_ids: tuple[str, ...]
    invalidated_condition_ids: tuple[str, ...]
    reason_codes: tuple[str, ...]
    assessment_key: str
    grants_position_mutation_authority: bool = False
    grants_execution_authority: bool = False
    version: str = DECISION_THESIS_GUARD_VERSION


def _utc(value: datetime) -> datetime:
    return value.astimezone(timezone.utc) if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _validate_thesis(thesis: DecisionThesisDefinition) -> None:
    if not thesis.decision_id.strip():
        raise ValueError("decision_id is required")
    if thesis.thesis_version <= 0:
        raise ValueError("thesis_version must be positive")
    if not thesis.conditions:
        raise ValueError("thesis must contain at least one condition")
    ids = [row.condition_id.strip() for row in thesis.conditions]
    if any(not item for item in ids):
        raise ValueError("condition_id is required")
    if len(ids) != len(set(ids)):
        raise ValueError("condition ids must be unique")
    if any(not row.description.strip() for row in thesis.conditions):
        raise ValueError("condition description is required")


def _observation_identity(row: ThesisConditionObservation | None) -> dict[str, object] | None:
    if row is None:
        return None
    return {
        "condition_id": row.condition_id,
        "holds": row.holds,
        "observed_at": None if row.observed_at is None else _utc(row.observed_at).isoformat(),
        "evidence_reference": row.evidence_reference,
    }


def thesis_assessment_key(
    thesis: DecisionThesisDefinition,
    observations: Mapping[str, ThesisConditionObservation],
    *,
    assessed_at: datetime,
    maximum_age_seconds: int,
) -> str:
    payload = {
        "decision_id": thesis.decision_id,
        "thesis_version": thesis.thesis_version,
        "conditions": [
            {
                "condition_id": row.condition_id,
                "description": row.description,
                "severity": row.severity.value,
            }
            for row in thesis.conditions
        ],
        "observations": {
            row.condition_id: _observation_identity(observations.get(row.condition_id))
            for row in thesis.conditions
        },
        "assessed_at": _utc(assessed_at).isoformat(),
        "maximum_age_seconds": maximum_age_seconds,
        "version": DECISION_THESIS_GUARD_VERSION,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def evaluate_decision_thesis(
    thesis: DecisionThesisDefinition,
    observations: Iterable[ThesisConditionObservation],
    *,
    now: datetime | None = None,
    maximum_age_seconds: int = DEFAULT_MAX_OBSERVATION_AGE_SECONDS,
) -> ThesisGuardAssessment:
    """Evaluate whether an explicit decision thesis still holds.

    The result is advisory governance evidence only. REVIEW_EXIT and
    REVIEW_REDUCE are requests for human/operator review; they never mutate a
    position or submit/cancel an order.
    """
    _validate_thesis(thesis)
    if maximum_age_seconds <= 0:
        raise ValueError("maximum_age_seconds must be positive")
    assessed_at = _utc(now or datetime.now(timezone.utc))

    rows: dict[str, ThesisConditionObservation] = {}
    for observation in observations:
        key = observation.condition_id.strip()
        if not key:
            raise ValueError("observation condition_id is required")
        if key in rows:
            raise ValueError("duplicate observation condition_id")
        rows[key] = observation

    defined_ids = {row.condition_id for row in thesis.conditions}
    unknown = set(rows) - defined_ids
    if unknown:
        raise ValueError(f"observations contain unknown conditions: {sorted(unknown)}")

    missing: list[str] = []
    stale: list[str] = []
    invalidated: list[str] = []
    reduce_invalidated: list[str] = []
    exit_invalidated: list[str] = []
    reasons: list[str] = []

    by_id = {row.condition_id: row for row in thesis.conditions}
    for definition in thesis.conditions:
        observation = rows.get(definition.condition_id)
        if observation is None or observation.holds is None or observation.observed_at is None:
            missing.append(definition.condition_id)
            reasons.append(f"THESIS_CONDITION_DATA_GAP:{definition.condition_id}")
            continue

        age = max(0.0, (assessed_at - _utc(observation.observed_at)).total_seconds())
        if age > maximum_age_seconds:
            stale.append(definition.condition_id)
            reasons.append(f"THESIS_CONDITION_STALE:{definition.condition_id}")
            continue

        if observation.holds is False:
            invalidated.append(definition.condition_id)
            if by_id[definition.condition_id].severity is ThesisConditionSeverity.EXIT:
                exit_invalidated.append(definition.condition_id)
                reasons.append(f"THESIS_EXIT_CONDITION_INVALIDATED:{definition.condition_id}")
            else:
                reduce_invalidated.append(definition.condition_id)
                reasons.append(f"THESIS_REDUCE_CONDITION_INVALIDATED:{definition.condition_id}")

    if exit_invalidated:
        state = ThesisGuardState.REVIEW_EXIT
    elif missing or stale:
        state = ThesisGuardState.DATA_GAP
    elif reduce_invalidated:
        state = ThesisGuardState.REVIEW_REDUCE
    else:
        state = ThesisGuardState.HOLD

    key = thesis_assessment_key(
        thesis,
        rows,
        assessed_at=assessed_at,
        maximum_age_seconds=maximum_age_seconds,
    )
    return ThesisGuardAssessment(
        state=state,
        missing_condition_ids=tuple(missing),
        stale_condition_ids=tuple(stale),
        invalidated_condition_ids=tuple(invalidated),
        reason_codes=tuple(reasons),
        assessment_key=key,
    )
