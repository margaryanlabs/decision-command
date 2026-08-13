from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Mapping

from .decision_object import (
    ReconsiderationCondition,
    StructuredDecision,
    decision_is_stale,
    evaluate_reconsideration_conditions,
)


TRIGGER_ENGINE_VERSION = "decision-trigger-v1"


@dataclass(slots=True, frozen=True)
class TriggerEvaluation:
    state: str
    satisfied: tuple[str, ...]
    pending: tuple[str, ...]
    expired: bool
    material_market_change: bool
    evaluated_at: datetime
    calculation_version: str = TRIGGER_ENGINE_VERSION


def evaluate_decision_triggers(
    decision: StructuredDecision,
    current_metrics: Mapping[str, Any],
    *,
    now: datetime | None = None,
    market_change_indicator: float | None = None,
) -> TriggerEvaluation:
    now = now or datetime.now(timezone.utc)
    results = evaluate_reconsideration_conditions(
        decision.reconsideration_conditions, current_metrics
    )
    satisfied = tuple(key for key, ok in results.items() if ok)
    pending = tuple(key for key, ok in results.items() if not ok)
    expired = now >= decision.expires_at
    material = abs(
        decision.market_change_indicator
        if market_change_indicator is None
        else market_change_indicator
    ) >= 1.0
    stale = decision_is_stale(
        decision,
        now=now,
        market_change_indicator=market_change_indicator,
    )
    if stale:
        state = "STALE_RECALCULATION_REQUIRED"
    elif results and not pending:
        state = "CONDITIONS_MET_RECALCULATE"
    elif satisfied:
        state = "PARTIAL_CHANGE"
    else:
        state = "NO_CHANGE"
    return TriggerEvaluation(state, satisfied, pending, expired, material, now)


def trigger_job_key(decision_id: str, evaluation: TriggerEvaluation) -> str:
    condition_key = ",".join(sorted(evaluation.satisfied)) or "none"
    return f"reevaluate:{decision_id}:{evaluation.state}:{condition_key}:{TRIGGER_ENGINE_VERSION}"
