from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_policy_lineage import MutationDistanceAssessment

MutationBudgetState = Literal["CONTROLLED", "TOO_NARROW", "TOO_BROAD", "INSUFFICIENT"]


@dataclass(frozen=True)
class MutationBudgetAssessment:
    state: MutationBudgetState
    changed_dimension_count: int
    structural_distance: Decimal
    parameter_distance: Decimal
    research_size_cap: Decimal
    reason: str


def assess_mutation_budget(
    mutation: MutationDistanceAssessment | None,
    *,
    min_changed_dimensions: int = 2,
    max_changed_dimensions: int = 4,
    max_structural_distance: Decimal = Decimal("0.72"),
    max_parameter_distance_with_broad_change: Decimal = Decimal("0.70"),
) -> MutationBudgetAssessment:
    """Keep successor research identifiable and bounded.

    A successor must differ enough from the retired policy to be meaningful, but changing
    nearly every policy subsystem at once destroys causal attribution and creates a new
    unbounded mutation lottery. Broad rewrites must be decomposed into staged challengers.
    """
    if mutation is None:
        return MutationBudgetAssessment(
            "INSUFFICIENT", 0, Decimal("0"), Decimal("0"), Decimal("0"),
            "mutation-distance evidence is required before assigning a research budget",
        )

    changed = len(mutation.changed_dimensions)
    if not mutation.rebirth_allowed or changed < min_changed_dimensions:
        return MutationBudgetAssessment(
            "TOO_NARROW", changed, mutation.structural_distance, mutation.parameter_distance, Decimal("0"),
            "candidate does not change enough independent policy dimensions for successor research",
        )

    too_broad = (
        changed > max_changed_dimensions
        or mutation.structural_distance > max_structural_distance
        or (changed >= max_changed_dimensions and mutation.parameter_distance > max_parameter_distance_with_broad_change)
    )
    if too_broad:
        return MutationBudgetAssessment(
            "TOO_BROAD", changed, mutation.structural_distance, mutation.parameter_distance, Decimal("0"),
            "candidate changes too many policy subsystems at once; decompose into staged identifiable challengers",
        )

    # More changes mean smaller initial research allocation even though this remains SHADOW-only.
    cap_by_dimensions = {
        2: Decimal("0.10"),
        3: Decimal("0.075"),
        4: Decimal("0.05"),
    }
    cap = cap_by_dimensions.get(changed, Decimal("0.05"))
    return MutationBudgetAssessment(
        "CONTROLLED", changed, mutation.structural_distance, mutation.parameter_distance, cap,
        "candidate has enough novelty for rebirth research while retaining interpretable blast radius",
    )
