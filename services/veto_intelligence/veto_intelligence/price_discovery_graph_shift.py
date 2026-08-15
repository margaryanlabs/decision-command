from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .price_discovery_graph import PriceDiscoveryGraph

GraphShiftState = Literal["STABLE", "DECAYING", "SHIFTED", "INSUFFICIENT"]


@dataclass(frozen=True)
class PriceDiscoveryGraphShift:
    state: GraphShiftState
    baseline_leader: str | None
    current_leader: str | None
    leader_score_retention: Decimal
    edge_overlap: Decimal
    trust_multiplier: Decimal
    reason: str


def assess_price_discovery_graph_shift(
    baseline: PriceDiscoveryGraph,
    current: PriceDiscoveryGraph,
    *,
    stable_retention: Decimal = Decimal("0.75"),
    decaying_retention: Decimal = Decimal("0.45"),
    stable_edge_overlap: Decimal = Decimal("0.60"),
    shifted_edge_overlap: Decimal = Decimal("0.25"),
) -> PriceDiscoveryGraphShift:
    """Compare a trusted baseline graph with the current graph without preserving stale priors.

    A confirmed change of dominant leader is a regime shift, not a reason to blend the
    old and new leaders. Edge overlap prevents a superficially unchanged leader from
    hiding a collapse in the propagation network beneath it.
    """
    if baseline.state in {"INSUFFICIENT", "FRAGMENTED"} or current.state == "INSUFFICIENT":
        return PriceDiscoveryGraphShift(
            "INSUFFICIENT",
            baseline.dominant_leader,
            current.dominant_leader,
            Decimal("0"),
            Decimal("0"),
            Decimal("0"),
            "baseline/current graph evidence is insufficient for a trusted transition assessment",
        )

    if baseline.leader_score > 0:
        retention = max(Decimal("0"), min(Decimal("1"), current.leader_score / baseline.leader_score))
    else:
        retention = Decimal("0")

    baseline_edges = {(e.source_exchange, e.target_exchange) for e in baseline.edges}
    current_edges = {(e.source_exchange, e.target_exchange) for e in current.edges}
    union = baseline_edges | current_edges
    overlap = Decimal(len(baseline_edges & current_edges)) / Decimal(len(union)) if union else Decimal("1")

    leader_changed = (
        baseline.dominant_leader is not None
        and current.dominant_leader is not None
        and baseline.dominant_leader != current.dominant_leader
    )

    if leader_changed:
        return PriceDiscoveryGraphShift(
            "SHIFTED",
            baseline.dominant_leader,
            current.dominant_leader,
            retention,
            overlap,
            Decimal("0"),
            "dominant price-discovery leader changed; historical graph prior is revoked",
        )

    if current.state == "FRAGMENTED" or overlap <= shifted_edge_overlap:
        return PriceDiscoveryGraphShift(
            "SHIFTED",
            baseline.dominant_leader,
            current.dominant_leader,
            retention,
            overlap,
            Decimal("0"),
            "price-discovery propagation network structurally shifted or fragmented",
        )

    if retention < decaying_retention or overlap < stable_edge_overlap or current.state == "WATCH":
        multiplier = max(Decimal("0.10"), min(Decimal("0.50"), retention * overlap))
        return PriceDiscoveryGraphShift(
            "DECAYING",
            baseline.dominant_leader,
            current.dominant_leader,
            retention,
            overlap,
            multiplier,
            "price-discovery structure is decaying; historical graph confidence is heavily discounted",
        )

    if retention >= stable_retention and overlap >= stable_edge_overlap and current.state == "CLEAR":
        return PriceDiscoveryGraphShift(
            "STABLE",
            baseline.dominant_leader,
            current.dominant_leader,
            retention,
            overlap,
            min(Decimal("1"), retention * overlap),
            "dominant leader and propagation network remain stable",
        )

    return PriceDiscoveryGraphShift(
        "DECAYING",
        baseline.dominant_leader,
        current.dominant_leader,
        retention,
        overlap,
        max(Decimal("0.10"), min(Decimal("0.50"), retention * overlap)),
        "graph transition evidence is mixed and cannot be treated as stable",
    )
