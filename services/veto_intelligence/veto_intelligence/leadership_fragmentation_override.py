from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .leadership_regime_shift import LeadershipRegimeAssessment

VenueState = Literal["ELIGIBLE", "WATCH", "EXCLUDE"]


@dataclass(frozen=True)
class LeadershipOverrideDecision:
    state: VenueState
    prior_weight: Decimal
    reason: str


_HARD_FAILURE_MARKERS = (
    "stale beyond hard limit",
    "basis is severely dislocated",
    "depth is severely depleted",
    "invalid venue mid price",
    "invalid price",
)


def apply_leadership_fragmentation_override(
    *,
    original_state: VenueState,
    exclusion_reason: str,
    is_price_discovery_leader: bool,
    leadership: LeadershipRegimeAssessment,
) -> LeadershipOverrideDecision:
    """Conservatively allow fresh leadership evidence to soften divergence-only exclusions.

    Historical leadership may never override hard market-data/liquidity failures. A fresh
    STABLE regime can only soften a pure consensus-divergence EXCLUDE to WATCH; it can
    never promote directly to ELIGIBLE. DECAYING/SHIFTED/INSUFFICIENT regimes do not
    rescue exclusions, preventing a stale leadership prior from surviving regime shifts.
    """
    reason_l = exclusion_reason.lower()
    if any(marker in reason_l for marker in _HARD_FAILURE_MARKERS):
        return LeadershipOverrideDecision(original_state, Decimal("0"), "hard venue failure cannot be overridden by leadership evidence")

    if original_state != "EXCLUDE":
        return LeadershipOverrideDecision(original_state, leadership.trusted_prior_weight, "leadership override is unnecessary for a non-excluded venue")

    divergence_only = "detached from cross-venue consensus" in reason_l or "price divergence" in reason_l
    if not divergence_only or not is_price_discovery_leader:
        return LeadershipOverrideDecision(original_state, Decimal("0"), "exclusion is not a leadership-resolvable divergence case")

    if leadership.state == "STABLE" and leadership.trusted_prior_weight >= Decimal("0.50"):
        return LeadershipOverrideDecision("WATCH", leadership.trusted_prior_weight, "fresh windows confirm price-discovery leadership; divergence-only exclusion softened to WATCH")

    if leadership.state == "DECAYING":
        return LeadershipOverrideDecision("EXCLUDE", leadership.trusted_prior_weight, "leadership prior is decaying and cannot rescue an excluded venue")

    return LeadershipOverrideDecision("EXCLUDE", Decimal("0"), "fresh evidence does not support using the historical leadership prior")
