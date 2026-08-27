from __future__ import annotations

from dataclasses import dataclass
from math import sqrt

from .venue_context import VenueContext, integrity_filter


EXECUTION_ROUTER_VERSION = "execution-router-v2"


@dataclass(slots=True, frozen=True)
class VenueExecutionProfile:
    venue: str
    spread_bps: float
    health_score: float
    market_type: str
    volume_24h_usd: float
    capacity_usd: float
    estimated_impact_bps: float | None
    estimated_total_cost_bps: float | None
    confidence: float
    eligible: bool
    reason: str = ""


@dataclass(slots=True, frozen=True)
class ExecutionSlice:
    venue: str
    notional_usd: float
    estimated_cost_bps: float | None
    confidence: float


@dataclass(slots=True, frozen=True)
class ExecutionPlan:
    state: str
    requested_notional_usd: float
    routable_notional_usd: float
    weighted_cost_bps: float | None
    slices: tuple[ExecutionSlice, ...]
    rejected_venues: tuple[str, ...]
    reasons: tuple[str, ...]
    version: str = EXECUTION_ROUTER_VERSION


def _capacity(row: VenueContext, *, explicit_capacity_usd: float | None) -> float:
    if explicit_capacity_usd is not None:
        return max(0.0, explicit_capacity_usd)
    if row.volume_24h_usd > 0:
        return max(10_000.0, min(500_000.0, row.volume_24h_usd * 0.0002))
    if row.open_interest_usd > 0:
        return max(10_000.0, min(250_000.0, row.open_interest_usd * 0.0001))
    return 25_000.0


def _proxy_impact_bps(notional_usd: float, capacity_usd: float, *, has_explicit_depth: bool) -> float | None:
    if capacity_usd <= 0:
        return None
    utilization = max(0.0, notional_usd / capacity_usd)
    base = 2.0 if has_explicit_depth else 5.0
    return round(base * sqrt(utilization), 3)


def build_venue_profiles(
    rows: list[VenueContext],
    *,
    target_notional_usd: float,
    fee_bps_by_venue: dict[str, float] | None = None,
    capacity_usd_by_venue: dict[str, float] | None = None,
    impact_bps_by_venue: dict[str, float] | None = None,
) -> tuple[VenueExecutionProfile, ...]:
    fee_bps_by_venue = fee_bps_by_venue or {}
    capacity_usd_by_venue = capacity_usd_by_venue or {}
    impact_bps_by_venue = impact_bps_by_venue or {}
    _, rejected = integrity_filter(rows)
    rejected_names = {row.venue for row in rejected}
    out: list[VenueExecutionProfile] = []
    for row in rows:
        if row.venue in rejected_names or row.health_status == "QUARANTINED":
            out.append(VenueExecutionProfile(
                row.venue,row.spread_bps,row.health_score,row.market_type,row.volume_24h_usd,
                0.0,None,None,0.0,False,row.health_reason or "VENUE_INTEGRITY_REJECTED",
            ))
            continue
        explicit_capacity = capacity_usd_by_venue.get(row.venue)
        capacity = _capacity(row, explicit_capacity_usd=explicit_capacity)
        clip = min(max(0.0,target_notional_usd), capacity)
        actual_impact = impact_bps_by_venue.get(row.venue)
        impact = max(0.0,float(actual_impact)) if actual_impact is not None else _proxy_impact_bps(
            clip,capacity,has_explicit_depth=explicit_capacity is not None
        )
        fee = max(0.0,float(fee_bps_by_venue.get(row.venue,0.0)))
        total = None if impact is None else row.spread_bps/2.0 + impact + fee
        has_depth = explicit_capacity is not None and actual_impact is not None
        confidence = min(1.0,max(0.0,row.health_score/100.0) * (0.98 if has_depth else 0.70 if explicit_capacity is not None else 0.60))
        eligible = capacity > 0 and row.health_score >= 50 and row.spread_bps <= 25
        reason = "" if eligible else "VENUE_COST_OR_HEALTH_LIMIT"
        out.append(VenueExecutionProfile(
            row.venue,round(row.spread_bps,3),round(row.health_score,1),row.market_type,
            row.volume_24h_usd,round(capacity,2),None if impact is None else round(impact,3),
            None if total is None else round(total,3),round(confidence,3),eligible,reason,
        ))
    return tuple(out)


def route_execution(
    rows: list[VenueContext],
    *,
    requested_notional_usd: float,
    expected_edge_bps: float | None,
    fee_bps_by_venue: dict[str, float] | None = None,
    capacity_usd_by_venue: dict[str, float] | None = None,
    impact_bps_by_venue: dict[str, float] | None = None,
    maximum_execution_cost_bps: float = 20.0,
    minimum_routable_fraction: float = 0.90,
) -> ExecutionPlan:
    if requested_notional_usd <= 0:
        return ExecutionPlan("VETO",requested_notional_usd,0.0,None,(),(),("NON_POSITIVE_NOTIONAL",))
    profiles = build_venue_profiles(
        rows,target_notional_usd=requested_notional_usd,
        fee_bps_by_venue=fee_bps_by_venue,capacity_usd_by_venue=capacity_usd_by_venue,
        impact_bps_by_venue=impact_bps_by_venue,
    )
    eligible = [p for p in profiles if p.eligible and p.estimated_total_cost_bps is not None]
    eligible.sort(key=lambda p:(p.estimated_total_cost_bps or 10_000,-p.confidence))
    remaining=requested_notional_usd
    slices:list[ExecutionSlice]=[]
    weighted_cost=0.0
    routed=0.0
    for p in eligible:
        if remaining <= 0:
            break
        clip=min(remaining,p.capacity_usd)
        if clip <= 0:
            continue
        cost=float(p.estimated_total_cost_bps or 0.0)
        slices.append(ExecutionSlice(p.venue,round(clip,2),round(cost,3),p.confidence))
        weighted_cost += clip*cost
        routed += clip
        remaining -= clip
    avg_cost = weighted_cost/routed if routed>0 else None
    reasons=[]
    state="ROUTE"
    if routed/requested_notional_usd < minimum_routable_fraction:
        state="WAIT"; reasons.append("INSUFFICIENT_CONFIDENT_EXECUTION_CAPACITY")
    if avg_cost is None:
        state="WAIT"; reasons.append("EXECUTION_COST_UNAVAILABLE")
    elif avg_cost > maximum_execution_cost_bps:
        state="WAIT"; reasons.append("EXECUTION_COST_ABOVE_POLICY")
    if expected_edge_bps is not None and avg_cost is not None and expected_edge_bps <= avg_cost:
        state="VETO"; reasons.append("EXECUTION_COST_CONSUMES_EXPECTED_EDGE")
    rejected=tuple(sorted(p.venue for p in profiles if not p.eligible))
    return ExecutionPlan(
        state,round(requested_notional_usd,2),round(routed,2),
        None if avg_cost is None else round(avg_cost,3),tuple(slices),rejected,tuple(reasons),
    )
