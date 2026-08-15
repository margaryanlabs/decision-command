from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_knowledge_criticality import KnowledgeCriticalityAssessment

MonitoringState = Literal["FRESH", "WATCH", "STALE", "CRITICAL_DRIFT", "INSUFFICIENT"]


@dataclass(frozen=True)
class KnowledgeMonitoringObservation:
    hypothesis_id: str
    age_hours: Decimal
    observed_drift: Decimal
    independent_windows: int
    current_confidence: Decimal


@dataclass(frozen=True)
class KnowledgeMonitoringDecision:
    hypothesis_id: str
    state: MonitoringState
    size_multiplier: Decimal
    requires_revalidation: bool
    reason: str


def evaluate_critical_knowledge_monitoring(
    criticality: KnowledgeCriticalityAssessment,
    observation: KnowledgeMonitoringObservation,
) -> KnowledgeMonitoringDecision:
    """Translate knowledge blast radius into fail-closed freshness/drift governance."""
    if observation.hypothesis_id != criticality.hypothesis_id:
        return KnowledgeMonitoringDecision(observation.hypothesis_id, "INSUFFICIENT", Decimal("0"), True, "hypothesis mismatch")
    if observation.independent_windows < criticality.required_independent_windows:
        return KnowledgeMonitoringDecision(observation.hypothesis_id, "INSUFFICIENT", Decimal("0"), True, "insufficient independent monitoring windows for criticality tier")

    age = max(Decimal("0"), Decimal(observation.age_hours))
    drift = abs(Decimal(observation.observed_drift))
    confidence = max(Decimal("0"), min(Decimal("1"), Decimal(observation.current_confidence)))

    if drift > Decimal(criticality.max_drift_tolerance):
        return KnowledgeMonitoringDecision(observation.hypothesis_id, "CRITICAL_DRIFT", Decimal("0"), True, f"drift {drift} exceeded {criticality.max_drift_tolerance} tolerance")
    if age > Decimal(criticality.max_revalidation_age_hours):
        return KnowledgeMonitoringDecision(observation.hypothesis_id, "STALE", Decimal("0"), True, f"knowledge age {age}h exceeded {criticality.max_revalidation_age_hours}h revalidation age")

    # Confidence thresholds become stricter as blast radius rises.
    floor = {
        "LOW": Decimal("0.65"),
        "MEDIUM": Decimal("0.75"),
        "HIGH": Decimal("0.85"),
        "SYSTEMIC": Decimal("0.92"),
    }[criticality.state]
    if confidence < floor:
        cap = Decimal("0.10") if criticality.state in {"LOW", "MEDIUM"} else Decimal("0.05")
        return KnowledgeMonitoringDecision(observation.hypothesis_id, "WATCH", cap, True, f"confidence {confidence} below {floor} floor for {criticality.state}")

    return KnowledgeMonitoringDecision(observation.hypothesis_id, "FRESH", Decimal("1"), False, "knowledge monitoring requirements satisfied")
