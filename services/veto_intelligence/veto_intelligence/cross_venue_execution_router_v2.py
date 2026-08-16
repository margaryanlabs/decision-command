from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

RouteState = Literal["ROUTE", "SPLIT", "HOLD", "BLOCK"]

@dataclass(frozen=True)
class VenueQuote:
    venue: str
    spread_bps: Decimal
    fee_bps: Decimal
    calibrated_slippage_bps: Decimal
    calibrated_impact_bps: Decimal
    latency_ms: Decimal
    venue_health: Decimal
    calibration_confidence: Decimal
    max_notional_usd: Decimal
    provenance_hash: str

@dataclass(frozen=True)
class VenueAllocation:
    venue: str
    notional_usd: Decimal
    expected_cost_bps: Decimal
    score: Decimal

@dataclass(frozen=True)
class ExecutionRoute:
    state: RouteState
    allocations: tuple[VenueAllocation, ...]
    planned_notional_usd: Decimal
    unallocated_notional_usd: Decimal
    weighted_expected_cost_bps: Decimal
    reason: str


def route_cross_venue_execution(
    *,
    requested_notional_usd: Decimal,
    venues: Sequence[VenueQuote],
    max_venue_fraction: Decimal = Decimal("0.65"),
    min_health: Decimal = Decimal("0.75"),
    min_confidence: Decimal = Decimal("0.60"),
    latency_penalty_per_100ms_bps: Decimal = Decimal("0.25"),
) -> ExecutionRoute:
    if requested_notional_usd <= 0:
        raise ValueError("requested_notional_usd must be positive")
    if not venues:
        return ExecutionRoute("HOLD", (), Decimal("0"), requested_notional_usd, Decimal("0"), "no venue quotes")
    if len({v.venue for v in venues}) != len(venues) or len({v.provenance_hash for v in venues}) != len(venues):
        return ExecutionRoute("BLOCK", (), Decimal("0"), requested_notional_usd, Decimal("0"), "duplicate venue or non-independent provenance")

    eligible = []
    for v in venues:
        if not v.provenance_hash or v.max_notional_usd <= 0:
            continue
        if v.venue_health < min_health or v.calibration_confidence < min_confidence:
            continue
        if min(v.spread_bps, v.fee_bps, v.calibrated_slippage_bps, v.calibrated_impact_bps, v.latency_ms) < 0:
            continue
        cost = v.spread_bps + v.fee_bps + v.calibrated_slippage_bps + v.calibrated_impact_bps
        cost += (v.latency_ms / Decimal("100")) * latency_penalty_per_100ms_bps
        confidence_penalty = (Decimal("1") - v.calibration_confidence) * Decimal("2")
        health_penalty = (Decimal("1") - v.venue_health) * Decimal("3")
        score = cost + confidence_penalty + health_penalty
        eligible.append((score, cost, v))

    if not eligible:
        return ExecutionRoute("HOLD", (), Decimal("0"), requested_notional_usd, Decimal("0"), "no venue passes health/calibration gate")

    eligible.sort(key=lambda x: x[0])
    remaining = requested_notional_usd
    allocations: list[VenueAllocation] = []
    max_per_venue = requested_notional_usd * max_venue_fraction
    for score, cost, v in eligible:
        if remaining <= 0:
            break
        cap = min(v.max_notional_usd, max_per_venue, remaining)
        if cap <= 0:
            continue
        allocations.append(VenueAllocation(v.venue, cap, cost, score))
        remaining -= cap

    planned = requested_notional_usd - remaining
    if planned <= 0:
        return ExecutionRoute("HOLD", (), Decimal("0"), requested_notional_usd, Decimal("0"), "eligible venues have no executable capacity")

    weighted = sum((a.expected_cost_bps * a.notional_usd for a in allocations), Decimal("0")) / planned
    state: RouteState = "ROUTE" if len(allocations) == 1 else "SPLIT"
    reason = "best total-cost venue selected" if state == "ROUTE" else "split execution minimizes concentration while respecting venue capacity"
    if remaining > 0:
        reason += "; residual notional held rather than forced into inferior/unsafe venues"
    return ExecutionRoute(state, tuple(allocations), planned, remaining, weighted, reason)
