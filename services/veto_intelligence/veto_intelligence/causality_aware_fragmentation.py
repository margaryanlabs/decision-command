from __future__ import annotations

from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Mapping, Sequence

from .cross_venue_lead_lag import VenueLeadLagAssessment
from .cross_venue_shock_fragmentation import (
    ShockFragmentationAssessment,
    VenueFragmentationAssessment,
)
from .leadership_fragmentation_override import apply_leadership_fragmentation_override
from .leadership_regime_shift import LeadershipRegimeAssessment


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
    leadership_regimes: Mapping[str, LeadershipRegimeAssessment] | None = None,
    leader_min_confidence: Decimal = Decimal("0.65"),
) -> CausalityAwareFragmentation:
    """Refine shock fragmentation without allowing stale leadership priors to override risk.

    A statistically supported price-discovery leader may soften only a pure divergence
    exclusion. When a rolling leadership regime is supplied, only fresh STABLE leadership
    may do so; DECAYING/SHIFTED/INSUFFICIENT evidence cannot rescue an excluded venue.
    Stale books, severe basis dislocation, depleted depth and invalid prices remain hard
    exclusions under every leadership regime. LAGGER/STALE evidence can only tighten.
    """
    ll: Mapping[str, VenueLeadLagAssessment] = {x.exchange: x for x in lead_lag}
    leadership_regimes = leadership_regimes or {}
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
            regime = leadership_regimes.get(venue.exchange)
            if regime is None:
                # Backward-compatible SHADOW behavior until the rolling regime state is
                # available. Runtime callers should supply it once enough windows exist.
                leaders.append(venue.exchange)
                if state == "EXCLUDE" and "detached from cross-venue consensus" in reason:
                    state = "WATCH"
                    reason += "; retained as WATCH because independent lead/lag evidence identifies venue as price-discovery leader"
            else:
                override = apply_leadership_fragmentation_override(
                    original_state=state,
                    exclusion_reason=reason,
                    is_price_discovery_leader=True,
                    leadership=regime,
                )
                state = override.state
                if regime.state == "STABLE":
                    leaders.append(venue.exchange)
                reason += f"; leadership regime={regime.state} retention={regime.confidence_retention} prior_weight={override.prior_weight}: {override.reason}"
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
