from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from itertools import combinations
from typing import Literal, Mapping, Sequence

InteractionState = Literal["COMPLETE", "INSUFFICIENT", "CONFOUNDED"]


@dataclass(frozen=True)
class HigherOrderInteraction:
    components: tuple[str, ...]
    order: int
    interaction_edge_bps: Decimal
    coalition_edge_bps: Decimal
    positive_synergy: bool
    destructive_interaction: bool


@dataclass(frozen=True)
class HigherOrderInteractionAssessment:
    state: InteractionState
    baseline_edge_bps: Decimal
    interactions: tuple[HigherOrderInteraction, ...]
    required_bundles: tuple[tuple[str, ...], ...]
    blocked_bundles: tuple[tuple[str, ...], ...]
    reason: str


def _mobius_interaction(
    coalition: tuple[str, ...],
    values: Mapping[frozenset[str], Decimal],
) -> Decimal:
    """Exact discrete interaction via Möbius inversion over coalition values."""
    total = Decimal("0")
    n = len(coalition)
    for r in range(n + 1):
        for subset in combinations(coalition, r):
            sign = Decimal("1") if (n - r) % 2 == 0 else Decimal("-1")
            total += sign * Decimal(values[frozenset(subset)])
    return total


def assess_higher_order_interactions(
    components: Sequence[str],
    coalition_edges_bps: Mapping[frozenset[str], Decimal],
    *,
    min_triple_synergy_bps: Decimal = Decimal("1.00"),
    min_quad_synergy_bps: Decimal = Decimal("1.50"),
    max_destructive_triple_bps: Decimal = Decimal("-1.00"),
    max_destructive_quad_bps: Decimal = Decimal("-1.50"),
) -> HigherOrderInteractionAssessment:
    """Attribute irreducible 3rd/4th-order mutation interactions.

    This is intentionally bounded to controlled successor mutations with 3-4 changed
    components. All lower-order coalitions are required so the interaction cannot be
    confused with additive or pairwise effects. Missing coalitions fail closed.
    """
    clean = tuple(sorted(set(components)))
    if len(clean) < 3 or len(clean) > 4:
        return HigherOrderInteractionAssessment(
            "INSUFFICIENT", Decimal("0"), (), (), (),
            "higher-order interaction attribution requires exactly three or four mutation components",
        )

    required_keys: set[frozenset[str]] = {frozenset()}
    for r in range(1, len(clean) + 1):
        required_keys.update(frozenset(x) for x in combinations(clean, r))
    missing = sorted((tuple(sorted(x)) for x in required_keys if x not in coalition_edges_bps))
    if missing:
        return HigherOrderInteractionAssessment(
            "INSUFFICIENT", Decimal("0"), (), (), (),
            f"missing controlled coalitions required for higher-order attribution: {missing}",
        )

    baseline = Decimal(coalition_edges_bps[frozenset()])
    interactions: list[HigherOrderInteraction] = []
    required_bundles: set[tuple[str, ...]] = set()
    blocked_bundles: set[tuple[str, ...]] = set()

    for order in (3, 4):
        if order > len(clean):
            continue
        for coalition in combinations(clean, order):
            interaction = _mobius_interaction(tuple(coalition), coalition_edges_bps)
            coalition_edge = Decimal(coalition_edges_bps[frozenset(coalition)]) - baseline
            min_positive = min_triple_synergy_bps if order == 3 else min_quad_synergy_bps
            max_negative = max_destructive_triple_bps if order == 3 else max_destructive_quad_bps
            positive = interaction >= min_positive and coalition_edge > 0
            destructive = interaction <= max_negative
            if positive:
                required_bundles.add(tuple(coalition))
            if destructive:
                blocked_bundles.add(tuple(coalition))
            interactions.append(
                HigherOrderInteraction(
                    tuple(coalition), order, interaction, coalition_edge, positive, destructive
                )
            )

    return HigherOrderInteractionAssessment(
        "COMPLETE",
        baseline,
        tuple(interactions),
        tuple(sorted(required_bundles)),
        tuple(sorted(blocked_bundles)),
        "bounded exact higher-order interaction attribution completed",
    )
