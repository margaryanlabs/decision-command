from __future__ import annotations

from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Mapping, Sequence

from .cross_venue_lead_lag import VenueLeadLagAssessment
from .cross_venue_shock_fragmentation import (
    ShockFragmentationAssessment,
    VenueFragmentationAssessment,
)


@dataclass(frozen=True)
class CausalityAwareFragmentation:
    state: str
    venues: tuple[VenueFragmentationAssessment, ...]
    leader_exchanges: tuple[str, ...]
    excluded_exchanges: tuple[str, ...]
    reason: str


def apply_lead_lag_causality(
    fragmentation: ShockFragmentationAssessment,
    lead_lag: Sequence[VenueLeadLagAssessment],
    *,
    leader_min_confidence: Decimal = Decimal("0.65"),
) -> CausalityAwareFragmentation:
    """Refine shock fragmentation without allowing lead/lag to override hard data failures.

    A statistically supported price-discovery leader may be downgraded from a pure
    divergence EXCLUDE to WATCH, but stale books, severe basis dislocation and depleted
    depth remain hard exclusions. LAGGER/STALE evidence can only make venue treatment
    stricter, never looser.
    """
    ll: Mapping[str, VenueLeadLagAssessment] = {x.exchange: x for x in lead_lag}
    adjusted: list[VenueFragmentationAssessment] = []
    leaders: list[str] = []

    for venue in fragmentation.venues:
        evidence = ll.get(venue.exchange)
        state = venue.state
        reason = venue.reason
        if evidence is None:
            adjusted.append(venue)
            continue

        hard_reason = any(
            marker in reason
            for marker in (
                "stale beyond hard limit",
                "basis is severely dislocated",
                "depth is severely depleted",
                "invalid venue mid price",
            )
        )
        if evidence.state == "LEADER" and evidence.confidence >= leader_min_confidence and not hard_reason:
            leaders.append(venue.exchange)
            if state == "EXCLUDE" and "detached from cross-venue consensus" in reason:
                state = "WATCH"
                reason = reason + "; retained as WATCH because independent lead/lag evidence identifies venue as price-discovery leader"
        elif evidence.state in {"LAGGER", "STALE"}:
            if state == "ELIGIBLE":
                state = "WATCH" if evidence.state == "LAGGER" else "EXCLUDE"
                reason = reason + f"; lead/lag model classifies venue as {evidence.state.lower()}"
            elif state == "WATCH" and evidence.state == "STALE":
                state = "EXCLUDE"
                reason = reason + "; stale-price causality confirms exclusion"
        adjusted.append(replace(venue, state=state, reason=reason))

    surviving = [v for v in adjusted if v.state != "EXCLUDE"]
    excluded = tuple(v.exchange for v in adjusted if v.state == "EXCLUDE")
    if len(surviving) < 2:
        state = "FRAGMENTED"
        reason = "fewer than two causality-qualified venues remain; fail closed"
    elif any(v.state == "WATCH" for v in adjusted) or excluded:
        state = "WATCH"
        reason = "routing restricted to causality-qualified surviving venues"
    else:
        state = "CLEAR"
        reason = "cross-venue alignment and lead/lag causality are consistent"
    return CausalityAwareFragmentation(state, tuple(adjusted), tuple(sorted(leaders)), excluded, reason)
