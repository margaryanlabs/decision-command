from __future__ import annotations

from dataclasses import dataclass

from .execution_router import ExecutionPlan, route_execution
from .orderbook_impact import BookSnapshot, capacity_at_slippage, estimate_fill
from .venue_context import VenueContext


DEPTH_ROUTING_VERSION = "depth-routing-v1"


@dataclass(slots=True, frozen=True)
class DepthRoutingInputs:
    capacity_usd_by_venue: dict[str, float]
    impact_bps_by_venue: dict[str, float]
    version: str = DEPTH_ROUTING_VERSION


def derive_depth_inputs(
    books: tuple[BookSnapshot, ...],
    *,
    side: str,
    requested_notional_usd: float,
    maximum_slippage_bps: float = 15.0,
) -> DepthRoutingInputs:
    capacities: dict[str, float] = {}
    impacts: dict[str, float] = {}
    for book in books:
        capacity = capacity_at_slippage(book,side=side,maximum_slippage_bps=maximum_slippage_bps)
        capacities[book.venue] = capacity
        if capacity <= 0:
            continue
        clip=min(requested_notional_usd,capacity)
        fill=estimate_fill(book,side=side,notional_usd=max(1.0,clip))
        if fill.slippage_bps is not None and fill.fill_ratio >= 0.999:
            impacts[book.venue]=fill.slippage_bps
    return DepthRoutingInputs(capacities,impacts)


def route_with_depth(
    venues: list[VenueContext],
    books: tuple[BookSnapshot, ...],
    *,
    side: str,
    requested_notional_usd: float,
    expected_edge_bps: float | None,
    fee_bps_by_venue: dict[str,float] | None = None,
    maximum_slippage_bps: float = 15.0,
    maximum_execution_cost_bps: float = 20.0,
) -> ExecutionPlan:
    depth=derive_depth_inputs(
        books,side=side,requested_notional_usd=requested_notional_usd,
        maximum_slippage_bps=maximum_slippage_bps,
    )
    return route_execution(
        venues,requested_notional_usd=requested_notional_usd,expected_edge_bps=expected_edge_bps,
        fee_bps_by_venue=fee_bps_by_venue,capacity_usd_by_venue=depth.capacity_usd_by_venue,
        impact_bps_by_venue=depth.impact_bps_by_venue,maximum_execution_cost_bps=maximum_execution_cost_bps,
    )
