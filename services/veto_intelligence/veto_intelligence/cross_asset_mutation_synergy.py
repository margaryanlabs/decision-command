from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from itertools import combinations
from typing import Literal, Mapping, Sequence

SynergyState = Literal["COMPLETE", "INSUFFICIENT", "CONFOUNDED"]


@dataclass(frozen=True)
class PairSynergy:
    left: str
    right: str
    interaction_edge_bps: Decimal
    standalone_left_bps: Decimal
    standalone_right_bps: Decimal
    pair_edge_bps: Decimal
    synergistic: bool
    antagonistic: bool


@dataclass(frozen=True)
class MutationSynergyAssessment:
    state: SynergyState
    baseline_edge_bps: Decimal
    pairs: tuple[PairSynergy, ...]
    required_bundles: tuple[tuple[str, str], ...]
    blocked_bundles: tuple[tuple[str, str], ...]
    reason: str


def assess_mutation_synergy(
    components: Sequence[str],
    coalition_edges_bps: Mapping[frozenset[str], Decimal],
    *,
    min_pair_synergy_bps: Decimal = Decimal("0.75"),
    max_antagonism_bps: Decimal = Decimal("-0.75"),
) -> MutationSynergyAssessment:
    """Measure pairwise interaction effects using controlled ablation coalitions.

    interaction(A,B) = v({A,B}) - v({A}) - v({B}) + v({}).
    This complements Shapley attribution: a component may be weak alone but valuable as
    part of a reproducible bundle. Missing baseline/singletons/pairs fails closed.
    """
    clean = tuple(sorted(set(components)))
    if len(clean) < 2 or len(clean) > 4:
        return MutationSynergyAssessment(
            "INSUFFICIENT", Decimal("0"), (), (), (),
            "pairwise synergy requires two to four controlled mutation components",
        )

    baseline_key = frozenset()
    if baseline_key not in coalition_edges_bps:
        return MutationSynergyAssessment(
            "INSUFFICIENT", Decimal("0"), (), (), (),
            "baseline coalition is required for interaction attribution",
        )
    baseline = Decimal(coalition_edges_bps[baseline_key])

    pairs: list[PairSynergy] = []
    required: set[tuple[str, str]] = set()
    blocked: set[tuple[str, str]] = set()
    for left, right in combinations(clean, 2):
        pair = tuple(sorted((left, right)))
        lk, rk, pk = frozenset({left}), frozenset({right}), frozenset({left, right})
        if lk not in coalition_edges_bps or rk not in coalition_edges_bps or pk not in coalition_edges_bps:
            return MutationSynergyAssessment(
                "INSUFFICIENT", baseline, tuple(pairs), tuple(sorted(required)), tuple(sorted(blocked)),
                f"missing singleton/pair ablation for {left}+{right}",
            )
        left_edge = Decimal(coalition_edges_bps[lk]) - baseline
        right_edge = Decimal(coalition_edges_bps[rk]) - baseline
        pair_edge = Decimal(coalition_edges_bps[pk]) - baseline
        interaction = pair_edge - left_edge - right_edge
        synergistic = interaction >= min_pair_synergy_bps and pair_edge > 0
        antagonistic = interaction <= max_antagonism_bps
        if synergistic:
            required.add(pair)
        if antagonistic:
            blocked.add(pair)
        pairs.append(
            PairSynergy(
                left, right, interaction, left_edge, right_edge, pair_edge,
                synergistic, antagonistic,
            )
        )

    return MutationSynergyAssessment(
        "COMPLETE", baseline, tuple(pairs), tuple(sorted(required)), tuple(sorted(blocked)),
        "controlled pairwise interaction attribution completed",
    )
