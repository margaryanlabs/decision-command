from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_venue_lead_lag import VenueReturnSeries, _corr
from .event_regime_classifier import EventType

GraphState = Literal["CLEAR", "WATCH", "FRAGMENTED", "INSUFFICIENT"]


@dataclass(frozen=True)
class PriceDiscoveryEdge:
    source_exchange: str
    target_exchange: str
    lag_steps: int
    forward_correlation: Decimal
    reverse_correlation: Decimal
    strength: Decimal
    confidence: Decimal


@dataclass(frozen=True)
class PriceDiscoveryNode:
    exchange: str
    outgoing_strength: Decimal
    incoming_strength: Decimal
    leadership_score: Decimal
    trusted_outgoing_edges: int


@dataclass(frozen=True)
class PriceDiscoveryGraph:
    event_type: EventType
    state: GraphState
    dominant_leader: str | None
    leader_score: Decimal
    leader_margin: Decimal
    edges: tuple[PriceDiscoveryEdge, ...]
    nodes: tuple[PriceDiscoveryNode, ...]
    reason: str


def build_price_discovery_graph(
    series: Sequence[VenueReturnSeries],
    *,
    event_type: EventType = "NORMAL",
    max_lag_steps: int = 3,
    min_points: int = 24,
    stale_book_age_ms: int = 3500,
    min_forward_correlation: Decimal = Decimal("0.30"),
    min_directional_separation: Decimal = Decimal("0.10"),
    min_edge_confidence: Decimal = Decimal("0.45"),
    min_leader_score: Decimal = Decimal("0.20"),
    min_leader_margin: Decimal = Decimal("0.08"),
) -> PriceDiscoveryGraph:
    """Build a directed venue-to-venue price-discovery network from return series.

    An edge A -> B exists only when A's current returns explain B's future returns
    materially better than B explains A. The graph is deliberately conservative:
    stale/short-history venues are excluded, reciprocal/weak leadership degrades the
    graph to WATCH, and fewer than two healthy venues fails closed as INSUFFICIENT.

    The event_type is part of the graph identity so independent NORMAL/FOMC/CPI/
    liquidation-cascade networks can be persisted and compared without mixing regimes.
    """
    valid = [
        s
        for s in series
        if len(s.returns_bps) >= min_points and s.book_age_ms < stale_book_age_ms
    ]
    if len(valid) < 2:
        return PriceDiscoveryGraph(
            event_type,
            "INSUFFICIENT",
            None,
            Decimal("0"),
            Decimal("0"),
            (),
            (),
            "fewer than two fresh venues have enough return history",
        )

    edges: list[PriceDiscoveryEdge] = []
    for i, source in enumerate(valid):
        for target in valid[i + 1 :]:
            best_forward = (Decimal("0"), 0)
            best_reverse = (Decimal("0"), 0)
            for lag in range(1, max_lag_steps + 1):
                n = min(len(source.returns_bps), len(target.returns_bps))
                if n <= lag + 6:
                    continue
                forward = _corr(source.returns_bps[-n:-lag], target.returns_bps[-n + lag :])
                reverse = _corr(target.returns_bps[-n:-lag], source.returns_bps[-n + lag :])
                if forward > best_forward[0]:
                    best_forward = (forward, lag)
                if reverse > best_reverse[0]:
                    best_reverse = (reverse, lag)

            fwd, fwd_lag = best_forward
            rev, rev_lag = best_reverse
            separation = fwd - rev
            if (
                fwd >= min_forward_correlation
                and separation >= min_directional_separation
            ):
                confidence = min(Decimal("1"), max(Decimal("0"), fwd * Decimal("0.6") + separation))
                if confidence >= min_edge_confidence:
                    edges.append(
                        PriceDiscoveryEdge(
                            source.exchange,
                            target.exchange,
                            fwd_lag,
                            fwd,
                            rev,
                            separation * confidence,
                            confidence,
                        )
                    )
            elif (
                rev >= min_forward_correlation
                and -separation >= min_directional_separation
            ):
                confidence = min(Decimal("1"), max(Decimal("0"), rev * Decimal("0.6") - separation))
                if confidence >= min_edge_confidence:
                    edges.append(
                        PriceDiscoveryEdge(
                            target.exchange,
                            source.exchange,
                            rev_lag,
                            rev,
                            fwd,
                            (-separation) * confidence,
                            confidence,
                        )
                    )

    nodes: list[PriceDiscoveryNode] = []
    for venue in valid:
        outgoing = sum((e.strength for e in edges if e.source_exchange == venue.exchange), Decimal("0"))
        incoming = sum((e.strength for e in edges if e.target_exchange == venue.exchange), Decimal("0"))
        trusted = sum(1 for e in edges if e.source_exchange == venue.exchange)
        nodes.append(
            PriceDiscoveryNode(
                venue.exchange,
                outgoing,
                incoming,
                outgoing - incoming,
                trusted,
            )
        )

    ranked = sorted(nodes, key=lambda n: n.leadership_score, reverse=True)
    top = ranked[0]
    second_score = ranked[1].leadership_score if len(ranked) > 1 else Decimal("0")
    margin = top.leadership_score - second_score

    if not edges:
        return PriceDiscoveryGraph(
            event_type,
            "WATCH",
            None,
            top.leadership_score,
            margin,
            (),
            tuple(nodes),
            "no trusted directional price-discovery edges; venues are aligned or evidence is weak",
        )

    if top.leadership_score < min_leader_score or margin < min_leader_margin:
        return PriceDiscoveryGraph(
            event_type,
            "WATCH",
            None,
            top.leadership_score,
            margin,
            tuple(edges),
            tuple(nodes),
            "price-discovery graph has no sufficiently dominant leader",
        )

    reachable_targets = {e.target_exchange for e in edges if e.source_exchange == top.exchange}
    expected_targets = max(1, len(valid) - 1)
    coverage = Decimal(len(reachable_targets)) / Decimal(expected_targets)
    if coverage < Decimal("0.50"):
        return PriceDiscoveryGraph(
            event_type,
            "FRAGMENTED",
            top.exchange,
            top.leadership_score,
            margin,
            tuple(edges),
            tuple(nodes),
            "dominant leader exists but its trusted propagation network covers less than half of peer venues",
        )

    return PriceDiscoveryGraph(
        event_type,
        "CLEAR",
        top.exchange,
        top.leadership_score,
        margin,
        tuple(edges),
        tuple(nodes),
        "directed price-discovery network has a dominant leader with sufficient peer propagation coverage",
    )
