from __future__ import annotations

from dataclasses import replace
from decimal import Decimal

from .cross_asset_mutation_inheritance_gate import MutationInheritanceDecision
from .cross_asset_mutation_synergy_stability import SynergyStabilityAssessment


def apply_synergy_stability_gate(
    base: MutationInheritanceDecision,
    stability: SynergyStabilityAssessment,
) -> MutationInheritanceDecision:
    """Apply slice robustness only when inheritance depends on a linked synergy bundle."""
    if base.state == "BLOCK" or not base.required_bundles:
        return base

    if stability.state in {"COLLAPSED", "INSUFFICIENT"}:
        return MutationInheritanceDecision(
            "BLOCK", (), tuple(sorted(set(base.allowed_dimensions + base.blocked_dimensions))),
            base.required_bundles, base.blocked_bundles, Decimal("0"),
            f"linked mutation bundle is {stability.state.lower()} across independent slices; inheritance blocked",
        )

    if stability.state == "FRAGILE":
        cap = min(base.research_size_cap, stability.size_multiplier, Decimal("0.025"))
        if cap <= 0:
            return MutationInheritanceDecision(
                "BLOCK", (), tuple(sorted(set(base.allowed_dimensions + base.blocked_dimensions))),
                base.required_bundles, base.blocked_bundles, Decimal("0"),
                "fragile synergy has no surviving research budget",
            )
        return replace(
            base,
            state="REDUCE",
            research_size_cap=cap,
            reason=f"{base.reason}; linked bundle is fragile across slices and limited to tiny SHADOW research",
        )

    return base
