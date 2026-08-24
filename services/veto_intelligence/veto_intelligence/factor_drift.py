from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum

from .decision_factor_attribution import FactorAttribution, FactorHealth


class FactorDriftState(StrEnum):
    STABLE = "STABLE"
    WATCH = "WATCH"
    QUARANTINE = "QUARANTINE"
    INSUFFICIENT = "INSUFFICIENT"


@dataclass(frozen=True)
class FactorDriftAssessment:
    factor: str
    state: FactorDriftState
    directional_accuracy_change: Decimal
    aligned_edge_change_bps: Decimal
    recent_health: FactorHealth
    reason_codes: tuple[str, ...]


def assess_factor_drift(
    *,
    baseline: FactorAttribution,
    recent: FactorAttribution,
    watch_accuracy_drop: Decimal = Decimal("0.10"),
    quarantine_accuracy_drop: Decimal = Decimal("0.20"),
    watch_edge_drop_bps: Decimal = Decimal("0.50"),
) -> FactorDriftAssessment:
    if baseline.factor != recent.factor:
        raise ValueError("baseline and recent factors must match")

    if baseline.health is FactorHealth.INSUFFICIENT or recent.health is FactorHealth.INSUFFICIENT:
        return FactorDriftAssessment(
            baseline.factor,
            FactorDriftState.INSUFFICIENT,
            Decimal("0"),
            Decimal("0"),
            recent.health,
            ("INSUFFICIENT_FACTOR_SAMPLE",),
        )

    accuracy_change = recent.directional_accuracy - baseline.directional_accuracy
    edge_change = recent.aligned_edge_bps - baseline.aligned_edge_bps
    reasons: list[str] = []

    if recent.health is FactorHealth.EDGE_DESTROYING:
        reasons.append("RECENT_FACTOR_EDGE_DESTROYING")
    if accuracy_change <= -quarantine_accuracy_drop:
        reasons.append("DIRECTIONAL_ACCURACY_COLLAPSED")
    if edge_change <= -(watch_edge_drop_bps * Decimal("2")):
        reasons.append("ALIGNED_EDGE_COLLAPSED")

    if reasons:
        return FactorDriftAssessment(
            baseline.factor,
            FactorDriftState.QUARANTINE,
            accuracy_change,
            edge_change,
            recent.health,
            tuple(reasons),
        )

    if accuracy_change <= -watch_accuracy_drop:
        reasons.append("DIRECTIONAL_ACCURACY_DEGRADED")
    if edge_change <= -watch_edge_drop_bps:
        reasons.append("ALIGNED_EDGE_DEGRADED")
    if recent.health is FactorHealth.NEUTRAL and baseline.health is FactorHealth.EDGE_CREATING:
        reasons.append("FACTOR_LOST_EDGE_STATUS")

    return FactorDriftAssessment(
        baseline.factor,
        FactorDriftState.WATCH if reasons else FactorDriftState.STABLE,
        accuracy_change,
        edge_change,
        recent.health,
        tuple(reasons),
    )
