from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_mutation_attribution import MutationAttributionAssessment
from .cross_asset_mutation_synergy import MutationSynergyAssessment

InheritanceState = Literal["ALLOW", "REDUCE", "BLOCK"]


@dataclass(frozen=True)
class MutationInheritanceDecision:
    state: InheritanceState
    allowed_dimensions: tuple[str, ...]
    blocked_dimensions: tuple[str, ...]
    required_bundles: tuple[tuple[str, str], ...]
    blocked_bundles: tuple[tuple[str, str], ...]
    research_size_cap: Decimal
    reason: str


def assess_mutation_inheritance(
    attribution: MutationAttributionAssessment,
    *,
    proposed_dimensions: Sequence[str],
    synergy: MutationSynergyAssessment | None = None,
    upstream_research_size_cap: Decimal = Decimal("1"),
) -> MutationInheritanceDecision:
    """Allow only attributed standalone dimensions or controlled synergistic bundles.

    Synergy can preserve a weak standalone component only as part of a proven pair. It
    never increases an upstream research cap. Antagonistic pairs cannot be inherited
    together even if both components have positive standalone attribution.
    """
    proposed = tuple(sorted(set(proposed_dimensions)))
    if attribution.state != "COMPLETE":
        return MutationInheritanceDecision(
            "BLOCK", (), proposed, (), (), Decimal("0"),
            "mutation attribution is not complete; successor components cannot be inherited safely",
        )

    recommended = {x.dimension for x in attribution.components if x.inherit_recommended}
    required_bundles: tuple[tuple[str, str], ...] = ()
    blocked_bundles: tuple[tuple[str, str], ...] = ()
    synergy_supported: set[str] = set()

    if synergy is not None and synergy.state == "COMPLETE":
        proposed_set = set(proposed)
        blocked_bundles = tuple(pair for pair in synergy.blocked_bundles if set(pair) <= proposed_set)
        if blocked_bundles:
            return MutationInheritanceDecision(
                "BLOCK", (), proposed, (), blocked_bundles, Decimal("0"),
                "proposed successor contains an antagonistic mutation bundle; decompose and research its components separately",
            )

        bundles: list[tuple[str, str]] = []
        for pair in synergy.required_bundles:
            weak_members = [x for x in pair if x not in recommended]
            if not weak_members:
                continue
            if set(pair) <= proposed_set:
                bundles.append(pair)
                synergy_supported.update(pair)
        required_bundles = tuple(sorted(bundles))

    allowed_set = {x for x in proposed if x in recommended or x in synergy_supported}
    allowed = tuple(x for x in proposed if x in allowed_set)
    blocked = tuple(x for x in proposed if x not in allowed_set)

    # A weak leg of a synergy pair is never allowed alone.
    if synergy is not None and synergy.state == "COMPLETE":
        for pair in synergy.required_bundles:
            weak = [x for x in pair if x not in recommended]
            if weak and any(x in proposed for x in weak) and not set(pair) <= set(proposed):
                return MutationInheritanceDecision(
                    "BLOCK", (), proposed, (), (), Decimal("0"),
                    f"synergy-supported component must remain bundled with its validated partner: {pair}",
                )

    if not allowed:
        return MutationInheritanceDecision(
            "BLOCK", (), blocked, required_bundles, blocked_bundles, Decimal("0"),
            "none of the proposed successor dimensions has positive standalone or controlled synergy attribution",
        )

    base_cap = Decimal("0.10") if len(allowed) <= 2 else Decimal("0.075")
    if required_bundles:
        base_cap = min(base_cap, Decimal("0.05"))
    if blocked:
        base_cap = min(base_cap, Decimal("0.05"))
    cap = min(max(Decimal("0"), upstream_research_size_cap), base_cap)
    if cap <= 0:
        return MutationInheritanceDecision(
            "BLOCK", (), proposed, required_bundles, blocked_bundles, Decimal("0"),
            "no upstream mutation research budget survives inheritance gates",
        )

    if blocked or required_bundles:
        return MutationInheritanceDecision(
            "REDUCE", allowed, blocked, required_bundles, blocked_bundles, cap,
            "only positively attributed standalone dimensions and intact proven synergy bundles may continue",
        )

    return MutationInheritanceDecision(
        "ALLOW", allowed, (), (), (), cap,
        "all proposed successor dimensions have positive controlled-ablation attribution",
    )
