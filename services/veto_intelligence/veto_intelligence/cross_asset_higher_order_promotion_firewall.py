from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

HigherOrderPromotionState = Literal["OBSERVE", "ELIGIBLE_STANDARD_PIPELINE", "LOCKED"]


@dataclass(frozen=True)
class HigherOrderPromotionEvidence:
    paired_episodes: int
    independent_windows: int
    posterior_superiority: Decimal
    cross_slice_positive_fraction: Decimal
    temporal_pass: bool
    censoring_pass: bool
    balance_pass: bool
    relapse_free: bool


@dataclass(frozen=True)
class HigherOrderPromotionDecision:
    state: HigherOrderPromotionState
    shadow_size_cap: Decimal
    reason: str


def assess_higher_order_promotion(
    evidence: HigherOrderPromotionEvidence,
    *,
    current_research_cap: Decimal,
    min_paired_episodes: int = 120,
    min_independent_windows: int = 5,
    min_posterior: Decimal = Decimal("0.95"),
    min_cross_slice_positive_fraction: Decimal = Decimal("0.75"),
) -> HigherOrderPromotionDecision:
    """Probation firewall for atomic 3/4-way successor bundles.

    This gate never promotes to live capital. Passing only returns the bundle to the
    ordinary SHADOW promotion pipeline. Until then the atomic bundle remains bounded by
    the already-approved tiny research cap.
    """
    cap = max(Decimal("0"), Decimal(current_research_cap))
    if not evidence.relapse_free:
        return HigherOrderPromotionDecision(
            "LOCKED", Decimal("0"),
            "atomic higher-order bundle relapsed during probation and is locked",
        )
    checks = (
        evidence.paired_episodes >= min_paired_episodes,
        evidence.independent_windows >= min_independent_windows,
        Decimal(evidence.posterior_superiority) >= min_posterior,
        Decimal(evidence.cross_slice_positive_fraction) >= min_cross_slice_positive_fraction,
        evidence.temporal_pass,
        evidence.censoring_pass,
        evidence.balance_pass,
    )
    if all(checks):
        return HigherOrderPromotionDecision(
            "ELIGIBLE_STANDARD_PIPELINE",
            min(cap, Decimal("0.03")),
            "atomic higher-order bundle completed independent post-bundle probation; it may enter the standard SHADOW promotion pipeline",
        )
    return HigherOrderPromotionDecision(
        "OBSERVE",
        min(cap, Decimal("0.03")),
        "atomic higher-order bundle remains in bounded SHADOW probation until independent evidence is complete",
    )
