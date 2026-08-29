from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .factor_attribution import FactorAttribution, FactorHealth


FACTOR_DRIFT_VERSION = "factor-drift-v2-advisory"


class FactorDriftState(StrEnum):
    STABLE = "STABLE"
    WATCH = "WATCH"
    QUARANTINE_CANDIDATE = "QUARANTINE_CANDIDATE"
    INSUFFICIENT = "INSUFFICIENT"


@dataclass(frozen=True, slots=True)
class FactorDriftAssessment:
    factor: str
    market_regime: str
    strategy_id: str
    state: FactorDriftState
    baseline_n: int
    recent_n: int
    directional_accuracy_change: float
    aligned_edge_change_bps: float
    adverse_edge_change_bps: float
    baseline_health: FactorHealth
    recent_health: FactorHealth
    reason_codes: tuple[str, ...]
    grants_weight_mutation_authority: bool = False
    grants_execution_authority: bool = False
    version: str = FACTOR_DRIFT_VERSION


def assess_factor_drift(
    *,
    baseline: FactorAttribution,
    recent: FactorAttribution,
    watch_accuracy_drop: float = 0.10,
    quarantine_accuracy_drop: float = 0.20,
    watch_edge_drop_bps: float = 0.50,
    quarantine_edge_drop_bps: float = 1.00,
    watch_adverse_increase_bps: float = 0.50,
    quarantine_adverse_increase_bps: float = 1.00,
) -> FactorDriftAssessment:
    """Compare non-overlapping baseline/recent factor summaries.

    QUARANTINE_CANDIDATE is governance evidence only. It cannot mutate model
    weights, disable a factor, change strategy promotion or grant execution.
    """
    identity = (baseline.factor, baseline.market_regime, baseline.strategy_id)
    if (recent.factor, recent.market_regime, recent.strategy_id) != identity:
        raise ValueError("baseline and recent factor segments must match")
    thresholds = (
        watch_accuracy_drop,
        quarantine_accuracy_drop,
        watch_edge_drop_bps,
        quarantine_edge_drop_bps,
        watch_adverse_increase_bps,
        quarantine_adverse_increase_bps,
    )
    if any(value < 0 for value in thresholds):
        raise ValueError("factor drift thresholds cannot be negative")
    if quarantine_accuracy_drop < watch_accuracy_drop:
        raise ValueError("quarantine accuracy threshold must be >= watch threshold")
    if quarantine_edge_drop_bps < watch_edge_drop_bps:
        raise ValueError("quarantine edge threshold must be >= watch threshold")
    if quarantine_adverse_increase_bps < watch_adverse_increase_bps:
        raise ValueError("quarantine adverse threshold must be >= watch threshold")

    accuracy_change = recent.directional_accuracy - baseline.directional_accuracy
    aligned_change = recent.aligned_edge_bps - baseline.aligned_edge_bps
    adverse_change = recent.adverse_edge_bps - baseline.adverse_edge_bps

    if baseline.health is FactorHealth.INSUFFICIENT or recent.health is FactorHealth.INSUFFICIENT:
        return FactorDriftAssessment(
            factor=baseline.factor,
            market_regime=baseline.market_regime,
            strategy_id=baseline.strategy_id,
            state=FactorDriftState.INSUFFICIENT,
            baseline_n=baseline.n,
            recent_n=recent.n,
            directional_accuracy_change=round(accuracy_change, 6),
            aligned_edge_change_bps=round(aligned_change, 6),
            adverse_edge_change_bps=round(adverse_change, 6),
            baseline_health=baseline.health,
            recent_health=recent.health,
            reason_codes=("INSUFFICIENT_FACTOR_SAMPLE",),
        )

    quarantine: list[str] = []
    if recent.health is FactorHealth.EDGE_DESTROYING:
        quarantine.append("RECENT_FACTOR_EDGE_DESTROYING")
    if accuracy_change <= -quarantine_accuracy_drop:
        quarantine.append("DIRECTIONAL_ACCURACY_COLLAPSED")
    if aligned_change <= -quarantine_edge_drop_bps:
        quarantine.append("ALIGNED_EDGE_COLLAPSED")
    if adverse_change >= quarantine_adverse_increase_bps:
        quarantine.append("ADVERSE_EDGE_SURGED")
    if quarantine:
        return FactorDriftAssessment(
            factor=baseline.factor,
            market_regime=baseline.market_regime,
            strategy_id=baseline.strategy_id,
            state=FactorDriftState.QUARANTINE_CANDIDATE,
            baseline_n=baseline.n,
            recent_n=recent.n,
            directional_accuracy_change=round(accuracy_change, 6),
            aligned_edge_change_bps=round(aligned_change, 6),
            adverse_edge_change_bps=round(adverse_change, 6),
            baseline_health=baseline.health,
            recent_health=recent.health,
            reason_codes=tuple(dict.fromkeys(quarantine)),
        )

    watch: list[str] = []
    if accuracy_change <= -watch_accuracy_drop:
        watch.append("DIRECTIONAL_ACCURACY_DEGRADED")
    if aligned_change <= -watch_edge_drop_bps:
        watch.append("ALIGNED_EDGE_DEGRADED")
    if adverse_change >= watch_adverse_increase_bps:
        watch.append("ADVERSE_EDGE_INCREASED")
    if baseline.health is FactorHealth.EDGE_CREATING and recent.health is FactorHealth.NEUTRAL:
        watch.append("FACTOR_LOST_EDGE_STATUS")

    return FactorDriftAssessment(
        factor=baseline.factor,
        market_regime=baseline.market_regime,
        strategy_id=baseline.strategy_id,
        state=FactorDriftState.WATCH if watch else FactorDriftState.STABLE,
        baseline_n=baseline.n,
        recent_n=recent.n,
        directional_accuracy_change=round(accuracy_change, 6),
        aligned_edge_change_bps=round(aligned_change, 6),
        adverse_edge_change_bps=round(adverse_change, 6),
        baseline_health=baseline.health,
        recent_health=recent.health,
        reason_codes=tuple(dict.fromkeys(watch)),
    )
