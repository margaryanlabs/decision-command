from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence


CROSS_VENUE_ROUTER_VERSION = "cross-venue-router-v1"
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
    version: str = CROSS_VENUE_ROUTER_VERSION


def route_cross_venue_execution(
    *,
    requested_notional_usd: Decimal,
    venues: Sequence[VenueQuote],
    max_venue_fraction: Decimal = Decimal("0.65"),
    min_health: Decimal = Decimal("0.75"),
    min_confidence: Decimal = Decimal("0.60"),
    latency_penalty_per_100ms_bps: Decimal = Decimal("0.25"),
    maximum_weighted_cost_bps: Decimal | None = None,
) -> ExecutionRoute:
    if requested_notional_usd <= 0:
        raise ValueError("requested_notional_usd must be positive")
    if not Decimal("0") < max_venue_fraction <= Decimal("1"):
        raise ValueError("max_venue_fraction must be in (0, 1]")
    if not Decimal("0") <= min_health <= Decimal("1"):
        raise ValueError("min_health must be in [0, 1]")
    if not Decimal("0") <= min_confidence <= Decimal("1"):
        raise ValueError("min_confidence must be in [0, 1]")
    if latency_penalty_per_100ms_bps < 0:
        raise ValueError("latency penalty cannot be negative")
    if maximum_weighted_cost_bps is not None and maximum_weighted_cost_bps < 0:
        raise ValueError("maximum weighted cost cannot be negative")
    if not venues:
        return ExecutionRoute("HOLD", (), Decimal("0"), requested_notional_usd, Decimal("0"), "NO_VENUE_QUOTES")

    venue_names = [v.venue.strip().lower() for v in venues]
    provenances = [v.provenance_hash for v in venues]
    if any(not name for name in venue_names):
        return ExecutionRoute("BLOCK", (), Decimal("0"), requested_notional_usd, Decimal("0"), "EMPTY_VENUE_IDENTITY")
    if len(set(venue_names)) != len(venue_names):
        return ExecutionRoute("BLOCK", (), Decimal("0"), requested_notional_usd, Decimal("0"), "DUPLICATE_VENUE")
    if any(not p for p in provenances) or len(set(provenances)) != len(provenances):
        return ExecutionRoute("BLOCK", (), Decimal("0"), requested_notional_usd, Decimal("0"), "NON_INDEPENDENT_PROVENANCE")

    eligible: list[tuple[Decimal, Decimal, VenueQuote]] = []
    for venue in venues:
        if venue.max_notional_usd <= 0:
            continue
        if not Decimal("0") <= venue.venue_health <= Decimal("1"):
            continue
        if not Decimal("0") <= venue.calibration_confidence <= Decimal("1"):
            continue
        if venue.venue_health < min_health or venue.calibration_confidence < min_confidence:
            continue
        components = (
            venue.spread_bps,
            venue.fee_bps,
            venue.calibrated_slippage_bps,
            venue.calibrated_impact_bps,
            venue.latency_ms,
        )
        if min(components) < 0:
            continue

        explicit_cost = (
            venue.spread_bps
            + venue.fee_bps
            + venue.calibrated_slippage_bps
            + venue.calibrated_impact_bps
        )
        latency_penalty = venue.latency_ms / Decimal("100") * latency_penalty_per_100ms_bps
        confidence_penalty = (Decimal("1") - venue.calibration_confidence) * Decimal("2")
        health_penalty = (Decimal("1") - venue.venue_health) * Decimal("3")
        score = explicit_cost + latency_penalty + confidence_penalty + health_penalty
        eligible.append((score, explicit_cost + latency_penalty, venue))

    if not eligible:
        return ExecutionRoute("HOLD", (), Decimal("0"), requested_notional_usd, Decimal("0"), "NO_SAFE_VENUE")

    eligible.sort(key=lambda row: (row[0], row[2].venue.lower()))
    remaining = requested_notional_usd
    allocations: list[VenueAllocation] = []
    max_per_venue = requested_notional_usd * max_venue_fraction

    for score, expected_cost, venue in eligible:
        if remaining <= 0:
            break
        allocation = min(venue.max_notional_usd, max_per_venue, remaining)
        if allocation <= 0:
            continue
        allocations.append(VenueAllocation(venue.venue, allocation, expected_cost, score))
        remaining -= allocation

    planned = requested_notional_usd - remaining
    if planned <= 0:
        return ExecutionRoute("HOLD", (), Decimal("0"), requested_notional_usd, Decimal("0"), "NO_EXECUTABLE_CAPACITY")

    weighted_cost = sum(
        (allocation.expected_cost_bps * allocation.notional_usd for allocation in allocations),
        Decimal("0"),
    ) / planned

    if maximum_weighted_cost_bps is not None and weighted_cost > maximum_weighted_cost_bps:
        return ExecutionRoute(
            "HOLD",
            (),
            Decimal("0"),
            requested_notional_usd,
            Decimal("0"),
            "WEIGHTED_EXECUTION_COST_ABOVE_POLICY",
        )

    state: RouteState = "ROUTE" if len(allocations) == 1 else "SPLIT"
    reason = "BEST_TOTAL_COST_ROUTE" if state == "ROUTE" else "SAFE_COST_AWARE_SPLIT"
    if remaining > 0:
        reason += ":RESIDUAL_HELD"

    return ExecutionRoute(
        state,
        tuple(allocations),
        planned,
        remaining,
        weighted_cost,
        reason,
    )
