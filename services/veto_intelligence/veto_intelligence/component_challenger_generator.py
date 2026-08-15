from __future__ import annotations

from dataclasses import dataclass, replace
from decimal import Decimal

from .component_policy_attribution import ComponentAttribution
from .offline_policy_optimizer import PolicyCandidate


@dataclass(frozen=True)
class ChallengerProposal:
    candidate: PolicyCandidate | None
    changed_component: str
    shadow_allocation_cap: Decimal
    reason: str


def generate_component_challenger(
    incumbent: PolicyCandidate,
    attribution: ComponentAttribution,
) -> ChallengerProposal:
    """Create the smallest possible SHADOW-only mutation for the suspected component.

    This function never broadens risk. It changes exactly one policy component and
    caps the new challenger at 10% SHADOW allocation until independent validation.
    """
    if attribution.component == "UNKNOWN" or attribution.confidence < Decimal("0.35"):
        return ChallengerProposal(None, "NONE", Decimal("0"), "component attribution is too weak; do not mutate policy")

    if attribution.component == "ENTRY":
        candidate = replace(incumbent, min_regime_confidence=min(Decimal("0.95"), incumbent.min_regime_confidence + Decimal("0.05")))
    elif attribution.component == "SIZE":
        candidate = replace(incumbent, size_multiplier=max(Decimal("0.25"), incumbent.size_multiplier * Decimal("0.5")))
    elif attribution.component == "STOP":
        candidate = replace(incumbent, stop_scale=max(Decimal("0.60"), incumbent.stop_scale * Decimal("0.85")))
    elif attribution.component == "TARGET":
        candidate = replace(incumbent, target_scale=min(Decimal("1.75"), incumbent.target_scale * Decimal("1.15")))
    elif attribution.component == "REGIME_FILTER":
        candidate = replace(incumbent, min_regime_confidence=min(Decimal("0.97"), incumbent.min_regime_confidence + Decimal("0.10")))
    elif attribution.component == "VENUE":
        # Venue is not encoded in PolicyCandidate; routing challengers must be evaluated
        # by the venue-router policy layer rather than silently mutating strategy logic.
        return ChallengerProposal(None, "VENUE", Decimal("0"), "venue attribution requires a routing-policy challenger, not strategy mutation")
    else:
        return ChallengerProposal(None, "NONE", Decimal("0"), "unsupported component")

    return ChallengerProposal(
        candidate=replace(candidate, name=f"{incumbent.name}__{attribution.component.lower()}_challenger"),
        changed_component=attribution.component,
        shadow_allocation_cap=Decimal("0.10"),
        reason=f"single-component SHADOW challenger generated from {attribution.component} attribution",
    )
