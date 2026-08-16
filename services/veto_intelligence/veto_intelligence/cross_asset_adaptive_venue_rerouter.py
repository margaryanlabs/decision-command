from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

RerouteAction = Literal["KEEP", "REALLOCATE", "HOLD", "BLOCK"]


@dataclass(frozen=True)
class VenueLiveFeedback:
    venue: str
    remaining_capacity_usd: Decimal
    expected_total_cost_bps: Decimal
    realized_total_cost_bps: Decimal | None
    venue_health: Decimal
    calibration_confidence: Decimal
    snapshot_id: str
    provenance_hash: str


@dataclass(frozen=True)
class VenueRerouteAllocation:
    venue: str
    notional_usd: Decimal
    effective_cost_bps: Decimal


@dataclass(frozen=True)
class AdaptiveRerouteDecision:
    action: RerouteAction
    planned_usd: Decimal
    residual_usd: Decimal
    allocations: tuple[VenueRerouteAllocation, ...]
    excluded_venues: tuple[str, ...]
    reason: str


def reroute_remaining_notional(
    *,
    remaining_notional_usd: Decimal,
    feedback: Sequence[VenueLiveFeedback],
    max_single_venue_fraction: Decimal = Decimal("0.65"),
    min_health: Decimal = Decimal("0.70"),
    min_confidence: Decimal = Decimal("0.65"),
    material_cost_overshoot: Decimal = Decimal("1.25"),
) -> AdaptiveRerouteDecision:
    if remaining_notional_usd < 0:
        raise ValueError("remaining_notional_usd must be non-negative")
    if remaining_notional_usd == 0:
        return AdaptiveRerouteDecision("KEEP", Decimal("0"), Decimal("0"), (), (), "nothing remains to route")

    venues = [x.venue for x in feedback]
    snaps = [x.snapshot_id for x in feedback]
    prov = [x.provenance_hash for x in feedback]
    if len(venues) != len(set(venues)) or len(snaps) != len(set(snaps)) or len(prov) != len(set(prov)):
        return AdaptiveRerouteDecision("BLOCK", Decimal("0"), remaining_notional_usd, (), tuple(sorted(set(venues))), "duplicate venue/snapshot/provenance in live routing feedback")
    if any(not x.snapshot_id or not x.provenance_hash for x in feedback):
        return AdaptiveRerouteDecision("BLOCK", Decimal("0"), remaining_notional_usd, (), tuple(venues), "missing live routing provenance")

    eligible: list[tuple[VenueLiveFeedback, Decimal]] = []
    excluded: list[str] = []
    for x in feedback:
        if x.remaining_capacity_usd <= 0 or x.venue_health < min_health or x.calibration_confidence < min_confidence:
            excluded.append(x.venue)
            continue
        if x.expected_total_cost_bps < 0 or (x.realized_total_cost_bps is not None and x.realized_total_cost_bps < 0):
            excluded.append(x.venue)
            continue
        effective = x.expected_total_cost_bps
        if x.realized_total_cost_bps is not None:
            effective = max(effective, x.realized_total_cost_bps)
            if x.expected_total_cost_bps > 0 and x.realized_total_cost_bps / x.expected_total_cost_bps >= material_cost_overshoot:
                # Penalize venues whose live fills have materially deteriorated.
                effective *= Decimal("1.20")
        # Confidence/health penalties make a superficially cheap venue less attractive when trust is weak.
        effective += (Decimal("1") - x.venue_health) * Decimal("5")
        effective += (Decimal("1") - x.calibration_confidence) * Decimal("5")
        eligible.append((x, effective))

    if not eligible:
        return AdaptiveRerouteDecision("HOLD", Decimal("0"), remaining_notional_usd, (), tuple(sorted(excluded)), "no healthy calibrated venue has safe remaining capacity")

    eligible.sort(key=lambda t: (t[1], t[0].venue))
    remaining = remaining_notional_usd
    allocations: list[VenueRerouteAllocation] = []
    per_venue_cap = remaining_notional_usd * max_single_venue_fraction
    for venue, effective_cost in eligible:
        if remaining <= 0:
            break
        amount = min(remaining, venue.remaining_capacity_usd, per_venue_cap)
        if amount <= 0:
            continue
        allocations.append(VenueRerouteAllocation(venue.venue, amount, effective_cost))
        remaining -= amount

    planned = remaining_notional_usd - remaining
    if planned <= 0:
        return AdaptiveRerouteDecision("HOLD", Decimal("0"), remaining_notional_usd, (), tuple(sorted(excluded)), "safe re-routing capacity is unavailable")
    action: RerouteAction = "REALLOCATE" if len(allocations) > 0 else "KEEP"
    return AdaptiveRerouteDecision(action, planned, remaining, tuple(allocations), tuple(sorted(excluded)), "remaining notional re-priced using live realized cost, venue health, confidence and capacity")
