from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_mutation_attribution import MutationAttributionAssessment

InheritanceState = Literal["ALLOW", "REDUCE", "BLOCK"]


@dataclass(frozen=True)
class MutationInheritanceDecision:
    state: InheritanceState
    allowed_dimensions: tuple[str, ...]
    blocked_dimensions: tuple[str, ...]
    research_size_cap: Decimal
    reason: str


def assess_mutation_inheritance(
    attribution: MutationAttributionAssessment,
    *,
    proposed_dimensions: Sequence[str],
) -> MutationInheritanceDecision:
    """Allow only empirically attributed mutation dimensions into the next research generation."""
    proposed = tuple(sorted(set(proposed_dimensions)))
    if attribution.state != "COMPLETE":
        return MutationInheritanceDecision(
            "BLOCK", (), proposed, Decimal("0"),
            "mutation attribution is not complete; successor components cannot be inherited safely",
        )

    recommended = {x.dimension for x in attribution.components if x.inherit_recommended}
    allowed = tuple(x for x in proposed if x in recommended)
    blocked = tuple(x for x in proposed if x not in recommended)
    if not allowed:
        return MutationInheritanceDecision(
            "BLOCK", (), blocked, Decimal("0"),
            "none of the proposed successor dimensions has positive controlled-ablation attribution",
        )

    if blocked:
        return MutationInheritanceDecision(
            "REDUCE", allowed, blocked, Decimal("0.05"),
            "only positively attributed dimensions may continue; unsupported components are stripped from the next generation",
        )

    cap = Decimal("0.10") if len(allowed) <= 2 else Decimal("0.075")
    return MutationInheritanceDecision(
        "ALLOW", allowed, (), cap,
        "all proposed successor dimensions have positive controlled-ablation attribution",
    )
