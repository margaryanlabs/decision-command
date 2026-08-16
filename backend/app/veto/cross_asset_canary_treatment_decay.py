from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from math import log
from typing import Iterable


class TreatmentPersistenceState(str, Enum):
    PERSISTENT = "PERSISTENT"
    DECAYING = "DECAYING"
    TRANSIENT = "TRANSIENT"
    REVERSING = "REVERSING"
    INSUFFICIENT = "INSUFFICIENT"
    CONTAMINATED = "CONTAMINATED"


@dataclass(frozen=True)
class PostTreatmentPoint:
    event_time: int
    incremental_edge_bps: float
    provenance_hash: str
    independent_windows: int = 1


@dataclass(frozen=True)
class TreatmentPersistenceAssessment:
    state: TreatmentPersistenceState
    initial_effect_bps: float
    terminal_effect_bps: float
    retention_ratio: float
    estimated_half_life_windows: float | None
    positive_window_fraction: float
    observed_horizon: int
    reason: str


def _estimate_half_life(initial: float, terminal: float, horizon: int) -> float | None:
    if initial <= 0 or terminal <= 0 or horizon <= 0:
        return None
    ratio = terminal / initial
    if ratio >= 1.0:
        return float("inf")
    if ratio <= 0:
        return None
    decay_rate = -log(ratio) / horizon
    if decay_rate <= 0:
        return float("inf")
    return log(2.0) / decay_rate


def assess_treatment_persistence(
    points: Iterable[PostTreatmentPoint],
    *,
    min_points: int = 4,
    min_independent_windows: int = 6,
    persistent_retention: float = 0.65,
    transient_retention: float = 0.25,
) -> TreatmentPersistenceAssessment:
    pts = sorted(points, key=lambda p: p.event_time)
    if len(pts) < min_points:
        return TreatmentPersistenceAssessment(
            TreatmentPersistenceState.INSUFFICIENT, 0.0, 0.0, 0.0, None, 0.0,
            pts[-1].event_time if pts else 0, "not enough post-treatment points",
        )
    if any(p.event_time <= 0 for p in pts):
        return TreatmentPersistenceAssessment(
            TreatmentPersistenceState.CONTAMINATED, 0.0, 0.0, 0.0, None, 0.0, 0,
            "pre-treatment observation present in persistence sample",
        )
    if len({p.event_time for p in pts}) != len(pts):
        return TreatmentPersistenceAssessment(
            TreatmentPersistenceState.CONTAMINATED, 0.0, 0.0, 0.0, None, 0.0, 0,
            "duplicate event-time observation",
        )
    provenances = [p.provenance_hash for p in pts]
    if any(not x for x in provenances) or len(set(provenances)) != len(provenances):
        return TreatmentPersistenceAssessment(
            TreatmentPersistenceState.CONTAMINATED, 0.0, 0.0, 0.0, None, 0.0, 0,
            "missing or reused provenance snapshot",
        )
    if sum(max(0, p.independent_windows) for p in pts) < min_independent_windows:
        return TreatmentPersistenceAssessment(
            TreatmentPersistenceState.INSUFFICIENT, 0.0, 0.0, 0.0, None, 0.0,
            pts[-1].event_time, "insufficient independent post-treatment windows",
        )

    initial = pts[0].incremental_edge_bps
    terminal = pts[-1].incremental_edge_bps
    horizon = pts[-1].event_time - pts[0].event_time
    if initial <= 0:
        return TreatmentPersistenceAssessment(
            TreatmentPersistenceState.INSUFFICIENT, initial, terminal, 0.0, None, 0.0,
            pts[-1].event_time, "no positive initial causal treatment effect",
        )

    retention = terminal / initial
    positive_fraction = sum(1 for p in pts if p.incremental_edge_bps > 0) / len(pts)
    half_life = _estimate_half_life(initial, terminal, horizon)

    if terminal < 0 or positive_fraction < 0.5:
        state = TreatmentPersistenceState.REVERSING
        reason = "treatment effect reversed across the observed horizon"
    elif retention >= persistent_retention and positive_fraction >= 0.75:
        state = TreatmentPersistenceState.PERSISTENT
        reason = "material treatment effect persists across post-rollout windows"
    elif retention < transient_retention:
        state = TreatmentPersistenceState.TRANSIENT
        reason = "initial effect decayed to a small fraction of its initial magnitude"
    else:
        state = TreatmentPersistenceState.DECAYING
        reason = "treatment effect remains positive but decays materially"

    return TreatmentPersistenceAssessment(
        state, initial, terminal, retention, half_life, positive_fraction,
        pts[-1].event_time, reason,
    )


def persistence_allocation_cap(
    assessment: TreatmentPersistenceAssessment,
    upstream_cap: float,
) -> tuple[str, float]:
    cap = max(0.0, upstream_cap)
    if assessment.state == TreatmentPersistenceState.PERSISTENT:
        return "ADVANCE_OK", cap
    if assessment.state == TreatmentPersistenceState.DECAYING:
        return "HOLD", min(cap, 0.01)
    if assessment.state in {
        TreatmentPersistenceState.TRANSIENT,
        TreatmentPersistenceState.REVERSING,
        TreatmentPersistenceState.CONTAMINATED,
    }:
        return "ROLLBACK", 0.0
    return "BLOCK", 0.0
