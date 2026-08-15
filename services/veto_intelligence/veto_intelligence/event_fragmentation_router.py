from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Sequence

from .causality_aware_fragmentation import CausalityAwareFragmentation
from .cross_venue_shock_fragmentation import ShockFragmentationAssessment
from .event_venue_router import EventVenueCandidate, EventVenueRoute, route_event_venue
from .price_discovery_graph import PriceDiscoveryGraph
from .price_discovery_graph_shift import PriceDiscoveryGraphShift


@dataclass(frozen=True)
class FragmentationAwareRoute:
    exchange: str | None
    action: str
    stressed_net_edge_bps: Decimal
    size_multiplier: Decimal
    reason: str


def route_event_with_fragmentation(
    candidates: Sequence[EventVenueCandidate],
    fragmentation: ShockFragmentationAssessment | CausalityAwareFragmentation,
    *,
    price_discovery_graph: PriceDiscoveryGraph | None = None,
    graph_shift: PriceDiscoveryGraphShift | None = None,
) -> FragmentationAwareRoute:
    if fragmentation.state == "FRAGMENTED":
        return FragmentationAwareRoute(None, "NO_TRADE", Decimal("0"), Decimal("0"), "cross-venue shock market is fragmented; event routing disabled")

    if price_discovery_graph is not None and price_discovery_graph.state in {"FRAGMENTED", "INSUFFICIENT"}:
        return FragmentationAwareRoute(
            None,
            "NO_TRADE",
            Decimal("0"),
            Decimal("0"),
            f"price-discovery graph is {price_discovery_graph.state.lower()}; directional propagation cannot be trusted",
        )

    if graph_shift is not None and graph_shift.state in {"SHIFTED", "INSUFFICIENT"}:
        return FragmentationAwareRoute(
            None,
            "NO_TRADE",
            Decimal("0"),
            Decimal("0"),
            f"price-discovery graph transition is {graph_shift.state.lower()}; historical propagation prior is not trusted",
        )

    states = {v.exchange: v.state for v in fragmentation.venues}
    surviving = [c for c in candidates if states.get(c.exchange) != "EXCLUDE"]
    if len(surviving) < 2:
        return FragmentationAwareRoute(None, "NO_TRADE", Decimal("0"), Decimal("0"), "fewer than two cross-validated venues survive fragmentation checks")

    route: EventVenueRoute = route_event_venue(surviving)
    if route.exchange is None:
        return FragmentationAwareRoute(None, "NO_TRADE", Decimal("0"), Decimal("0"), route.reason)

    # Price discovery and execution quality are separate concepts. A venue may lead
    # discovery while another venue remains the safer/cheaper execution destination.
    # The graph therefore gates signal trust and size, but never forces execution on
    # the dominant leader.
    action = route.action
    size = route.size_multiplier
    reason = route.reason

    if price_discovery_graph is not None and price_discovery_graph.state == "WATCH":
        action = "REDUCE"
        size = min(size, Decimal("0.35"))
        reason += " Price-discovery leadership is ambiguous; SHADOW size capped at 35%."

    if graph_shift is not None and graph_shift.state == "DECAYING":
        action = "REDUCE"
        size = min(size, Decimal("0.25"), graph_shift.trust_multiplier)
        reason += " Price-discovery propagation is decaying; SHADOW size capped by transition trust."

    # WATCH never increases risk. Preserve an existing REDUCE and cap an otherwise
    # ALLOW/ROUTE decision at half SHADOW size until venues re-converge. This applies
    # equally to raw fragmentation and causality-aware fragmentation.
    if fragmentation.state == "WATCH":
        action = "REDUCE"
        size = min(size, Decimal("0.50"))
        reason += " Cross-venue fragmentation/causality is WATCH; SHADOW size capped at 50%."

    return FragmentationAwareRoute(route.exchange, action, route.stressed_net_edge_bps, size, reason)
