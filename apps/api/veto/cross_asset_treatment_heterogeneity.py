from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from statistics import mean
from typing import Iterable


class PortabilityState(str, Enum):
    PORTABLE = "PORTABLE"
    FRAGILE = "FRAGILE"
    NON_PORTABLE = "NON_PORTABLE"
    INSUFFICIENT = "INSUFFICIENT"
    CONTAMINATED = "CONTAMINATED"


@dataclass(frozen=True)
class TreatmentSlice:
    slice_id: str
    event_type: str
    volatility: str
    liquidity: str
    session: str
    effect_bps: float
    sample_size: int
    independent_windows: int
    critical: bool = False
    provenance_hash: str = ""


@dataclass(frozen=True)
class PortabilityAssessment:
    state: PortabilityState
    average_effect_bps: float
    minimum_effect_bps: float
    positive_slice_fraction: float
    critical_slice_pass_fraction: float
    eligible_slice_count: int
    reasons: tuple[str, ...]
    allocation_multiplier: float


def assess_treatment_portability(
    slices: Iterable[TreatmentSlice],
    *,
    min_sample_size: int = 24,
    min_windows: int = 3,
    material_effect_bps: float = 0.5,
    critical_floor_bps: float = 0.0,
) -> PortabilityAssessment:
    observations = list(slices)
    reasons: list[str] = []

    ids = [item.slice_id for item in observations]
    if len(ids) != len(set(ids)):
        return PortabilityAssessment(
            PortabilityState.CONTAMINATED, 0.0, 0.0, 0.0, 0.0, 0,
            ("duplicate slice_id",), 0.0,
        )

    provenance = [item.provenance_hash for item in observations if item.provenance_hash]
    if len(provenance) != len(set(provenance)):
        return PortabilityAssessment(
            PortabilityState.CONTAMINATED, 0.0, 0.0, 0.0, 0.0, 0,
            ("reused provenance across slices",), 0.0,
        )

    eligible = [
        item for item in observations
        if item.sample_size >= min_sample_size
        and item.independent_windows >= min_windows
        and item.provenance_hash
    ]
    if len(eligible) < 3:
        return PortabilityAssessment(
            PortabilityState.INSUFFICIENT, 0.0, 0.0, 0.0, 0.0, len(eligible),
            ("fewer than three independently evidenced context slices",), 0.0,
        )

    effects = [item.effect_bps for item in eligible]
    avg = mean(effects)
    minimum = min(effects)
    positive_fraction = sum(effect > 0.0 for effect in effects) / len(effects)

    critical = [item for item in eligible if item.critical]
    if not critical:
        return PortabilityAssessment(
            PortabilityState.INSUFFICIENT, avg, minimum, positive_fraction, 0.0,
            len(eligible), ("no independently evidenced critical context slice",), 0.0,
        )

    critical_pass_fraction = (
        sum(item.effect_bps >= critical_floor_bps for item in critical) / len(critical)
    )

    if any(item.effect_bps < critical_floor_bps for item in critical):
        reasons.append("at least one critical context has negative treatment effect")
        return PortabilityAssessment(
            PortabilityState.NON_PORTABLE, avg, minimum, positive_fraction,
            critical_pass_fraction, len(eligible), tuple(reasons), 0.0,
        )

    if avg < material_effect_bps:
        reasons.append("average heterogeneous treatment effect is not material")
        return PortabilityAssessment(
            PortabilityState.FRAGILE, avg, minimum, positive_fraction,
            critical_pass_fraction, len(eligible), tuple(reasons), 0.25,
        )

    if positive_fraction < 0.75 or critical_pass_fraction < 1.0:
        reasons.append("effect does not reproduce across enough context slices")
        return PortabilityAssessment(
            PortabilityState.FRAGILE, avg, minimum, positive_fraction,
            critical_pass_fraction, len(eligible), tuple(reasons), 0.25,
        )

    return PortabilityAssessment(
        PortabilityState.PORTABLE, avg, minimum, positive_fraction,
        critical_pass_fraction, len(eligible), ("portable across evidenced contexts",), 1.0,
    )


def portability_allocation_cap(
    upstream_allocation: float,
    assessment: PortabilityAssessment,
) -> float:
    if upstream_allocation <= 0:
        return 0.0
    if assessment.state in {
        PortabilityState.NON_PORTABLE,
        PortabilityState.INSUFFICIENT,
        PortabilityState.CONTAMINATED,
    }:
        return 0.0
    return min(upstream_allocation, upstream_allocation * assessment.allocation_multiplier)
