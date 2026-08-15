from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Sequence

from .causality_aware_fragmentation import CausalityAwareFragmentation
from .cross_venue_shock_fragmentation import ShockFragmentationAssessment
from .event_venue_router import EventVenueCandidate, EventVenueRoute, route_event_venue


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
) -> FragmentationAwareRoute:
    if fragmentation.state == "FRAGMENTED":
        return FragmentationAwareRoute(None, "NO_TRADE", Decimal("0"), Decimal("0"), "cross-venue shock market is fragmented; event routing disabled")

    states = {v.exchange: v.state for v in fragmentation.venues}
    surviving = [c for c in candidates if states.get(c.exchange) != "EXCLUDE"]
    if len(surviving) < 2:
        return FragmentationAwareRoute(None, "NO_TRADE", Decimal("0"), Decimal("0"), "fewer than two cross-validated venues survive fragmentation checks")

    route: EventVenueRoute = route_event_venue(surviving)
    if route.exchange is None:
        return FragmentationAwareRoute(None, "NO_TRADE", Decimal("0"), Decimal("0"), route.reason)

    # WATCH never increases risk. Preserve an existing REDUCE and cap an otherwise
    # ALLOW/ROUTE decision at half SHADOW size until venues re-converge. This applies
    # equally to raw fragmentation and causality-aware fragmentation.
    action = route.action
    size = route.size_multiplier
    reason = route.reason
    if fragmentation.state == "WATCH":
        action = "REDUCE"
        size = min(size, Decimal("0.50"))
        reason += " Cross-venue fragmentation/causality is WATCH; SHADOW size capped at 50%."

    return FragmentationAwareRoute(route.exchange, action, route.stressed_net_edge_bps, size, reason)
