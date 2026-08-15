from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_mutation_higher_order_interactions import HigherOrderInteractionAssessment

HigherOrderInheritanceState = Literal["ALLOW_RESEARCH", "REDUCE_RESEARCH", "BLOCK"]


@dataclass(frozen=True)
class HigherOrderBundleStability:
    bundle: tuple[str, ...]
    evaluated_slices: int
    positive_fraction: Decimal
    median_interaction_bps: Decimal
    worst_interaction_bps: Decimal
    state: Literal["STABLE", "FRAGILE", "COLLAPSED", "INSUFFICIENT"]


@dataclass(frozen=True)
class HigherOrderInheritanceDecision:
    state: HigherOrderInheritanceState
    atomic_bundles: tuple[tuple[str, ...], ...]
    blocked_bundles: tuple[tuple[str, ...], ...]
    research_size_cap: Decimal
    reason: str


def assess_higher_order_bundle_stability(
    bundle: Sequence[str],
    interaction_values_bps: Sequence[Decimal],
    *,
    min_slices: int = 3,
    stable_positive_fraction: Decimal = Decimal("0.75"),
    fragile_positive_fraction: Decimal = Decimal("0.50"),
) -> HigherOrderBundleStability:
    clean = tuple(sorted(set(bundle)))
    values = tuple(Decimal(x) for x in interaction_values_bps)
    if len(clean) not in (3, 4) or len(values) < min_slices:
        return HigherOrderBundleStability(
            clean, len(values), Decimal("0"), Decimal("0"), Decimal("0"), "INSUFFICIENT"
        )
    ordered = sorted(values)
    n = len(ordered)
    median = ordered[n // 2] if n % 2 else (ordered[n // 2 - 1] + ordered[n // 2]) / Decimal("2")
    positive_fraction = Decimal(sum(1 for x in values if x > 0)) / Decimal(n)
    worst = min(values)
    if median <= 0 or positive_fraction < fragile_positive_fraction:
        state = "COLLAPSED"
    elif positive_fraction >= stable_positive_fraction and worst >= Decimal("-0.25"):
        state = "STABLE"
    else:
        state = "FRAGILE"
    return HigherOrderBundleStability(clean, n, positive_fraction, median, worst, state)


def assess_higher_order_inheritance(
    interaction: HigherOrderInteractionAssessment,
    *,
    proposed_dimensions: Sequence[str],
    stability: Sequence[HigherOrderBundleStability],
    upstream_research_cap: Decimal,
) -> HigherOrderInheritanceDecision:
    """Fail-closed atomic inheritance for irreducible 3/4-way mutation bundles.

    Higher-order synergy is research evidence only. It never grants promotion and can
    never increase upstream risk. Required bundles must be inherited atomically; partial
    subsets are blocked because the measured edge is irreducible by construction.
    """
    proposed = tuple(sorted(set(proposed_dimensions)))
    if interaction.state != "COMPLETE":
        return HigherOrderInheritanceDecision(
            "BLOCK", (), tuple(sorted(interaction.blocked_bundles)), Decimal("0"),
            "higher-order interaction evidence is incomplete",
        )
    blocked = set(interaction.blocked_bundles)
    if any(set(bundle).issubset(proposed) for bundle in blocked):
        return HigherOrderInheritanceDecision(
            "BLOCK", (), tuple(sorted(blocked)), Decimal("0"),
            "proposed successor contains a destructive higher-order interaction bundle",
        )

    stable_by_bundle = {x.bundle: x for x in stability}
    required = tuple(sorted(interaction.required_bundles))
    if not required:
        return HigherOrderInheritanceDecision(
            "ALLOW_RESEARCH", (), tuple(sorted(blocked)), min(Decimal(upstream_research_cap), Decimal("0.05")),
            "no irreducible higher-order bundle requires atomic inheritance",
        )

    selected: list[tuple[str, ...]] = []
    cap = min(Decimal(upstream_research_cap), Decimal("0.03"))
    state: HigherOrderInheritanceState = "ALLOW_RESEARCH"
    for bundle in required:
        bundle_set = set(bundle)
        overlap = bundle_set.intersection(proposed)
        if overlap and not bundle_set.issubset(proposed):
            return HigherOrderInheritanceDecision(
                "BLOCK", tuple(selected), tuple(sorted(blocked)), Decimal("0"),
                f"higher-order bundle {bundle} is atomic; partial inheritance is forbidden",
            )
        if not bundle_set.issubset(proposed):
            continue
        s = stable_by_bundle.get(bundle)
        if s is None or s.state == "INSUFFICIENT":
            return HigherOrderInheritanceDecision(
                "BLOCK", tuple(selected), tuple(sorted(blocked)), Decimal("0"),
                f"higher-order bundle {bundle} lacks independent slice stability evidence",
            )
        if s.state == "COLLAPSED":
            return HigherOrderInheritanceDecision(
                "BLOCK", tuple(selected), tuple(sorted(blocked)), Decimal("0"),
                f"higher-order bundle {bundle} collapsed across independent slices",
            )
        selected.append(bundle)
        if s.state == "FRAGILE":
            state = "REDUCE_RESEARCH"
            cap = min(cap, Decimal("0.015"))
        else:
            cap = min(cap, Decimal("0.03"))

    return HigherOrderInheritanceDecision(
        state,
        tuple(selected),
        tuple(sorted(blocked)),
        cap,
        "higher-order successor bundles may continue only as atomic bounded SHADOW research",
    )
