from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from statistics import median
from typing import Literal, Sequence

SynergyStabilityState = Literal["STABLE", "FRAGILE", "COLLAPSED", "INSUFFICIENT"]


@dataclass(frozen=True)
class SynergySliceObservation:
    slice_key: str
    interaction_edge_bps: Decimal
    pair_edge_bps: Decimal
    sample_size: int


@dataclass(frozen=True)
class SynergyStabilityAssessment:
    state: SynergyStabilityState
    evaluated_slices: int
    positive_interaction_fraction: Decimal
    median_interaction_bps: Decimal
    worst_interaction_bps: Decimal
    worst_pair_edge_bps: Decimal
    size_multiplier: Decimal
    reason: str


def assess_synergy_stability(
    observations: Sequence[SynergySliceObservation],
    *,
    min_slices: int = 3,
    min_samples_per_slice: int = 15,
    stable_positive_fraction: Decimal = Decimal("0.75"),
    fragile_positive_fraction: Decimal = Decimal("0.50"),
    min_stable_median_interaction_bps: Decimal = Decimal("0.50"),
) -> SynergyStabilityAssessment:
    """Require a mutation interaction to survive independent market/time slices.

    Aggregate synergy is not enough: a linked bundle may continue only if the interaction
    is reproducible. Thin slices fail closed; fragile interactions remain tiny SHADOW
    research only and collapsed interactions are removed from inheritance.
    """
    valid = [x for x in observations if x.sample_size >= min_samples_per_slice]
    if len(valid) < min_slices:
        return SynergyStabilityAssessment(
            "INSUFFICIENT", len(valid), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"),
            "not enough independent well-sampled slices to validate mutation synergy",
        )

    interactions = [Decimal(x.interaction_edge_bps) for x in valid]
    pair_edges = [Decimal(x.pair_edge_bps) for x in valid]
    positive = sum(1 for x in interactions if x > 0)
    positive_fraction = Decimal(positive) / Decimal(len(valid))
    median_interaction = Decimal(str(median(interactions)))
    worst_interaction = min(interactions)
    worst_pair_edge = min(pair_edges)

    if median_interaction <= 0 or positive_fraction < fragile_positive_fraction or worst_pair_edge <= 0:
        return SynergyStabilityAssessment(
            "COLLAPSED", len(valid), positive_fraction, median_interaction, worst_interaction, worst_pair_edge, Decimal("0"),
            "pairwise interaction does not survive independent slices or loses positive pair edge",
        )

    stable = (
        positive_fraction >= stable_positive_fraction
        and median_interaction >= min_stable_median_interaction_bps
        and worst_interaction >= Decimal("-0.25")
        and worst_pair_edge > 0
    )
    if stable:
        return SynergyStabilityAssessment(
            "STABLE", len(valid), positive_fraction, median_interaction, worst_interaction, worst_pair_edge, Decimal("1"),
            "mutation synergy remains reproducible across independent slices",
        )

    return SynergyStabilityAssessment(
        "FRAGILE", len(valid), positive_fraction, median_interaction, worst_interaction, worst_pair_edge, Decimal("0.025"),
        "mutation synergy is positive on aggregate but unstable across slices; tiny SHADOW research only",
    )
