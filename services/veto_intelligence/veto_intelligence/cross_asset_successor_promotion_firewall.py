from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

FirewallState = Literal["LOCKED", "OBSERVE", "ELIGIBLE_STANDARD_PIPELINE"]


@dataclass(frozen=True)
class SuccessorPromotionEvidence:
    post_rebirth_paired_episodes: int
    independent_periods: int
    posterior_superiority: Decimal
    balance_passed: bool
    selection_bias_clear: bool
    censoring_passed: bool
    cross_stratum_robustness_passed: bool
    temporal_robustness_passed: bool
    relapse_free: bool


@dataclass(frozen=True)
class SuccessorPromotionFirewallDecision:
    state: FirewallState
    size_multiplier: Decimal
    may_enter_standard_promotion_pipeline: bool
    reason: str


def assess_successor_promotion_firewall(
    evidence: SuccessorPromotionEvidence,
    *,
    min_paired_episodes: int = 80,
    min_independent_periods: int = 4,
    min_posterior_superiority: Decimal = Decimal("0.95"),
) -> SuccessorPromotionFirewallDecision:
    """Keep reborn lineages isolated until post-rebirth evidence is independently mature.

    Passing this firewall never promotes to live capital. It only permits the successor to
    enter the ordinary SHADOW challenger/promotion governance from scratch.
    """
    if not evidence.relapse_free:
        return SuccessorPromotionFirewallDecision(
            "LOCKED", Decimal("0"), False,
            "reborn successor relapsed during probation; promotion firewall hard-locks the lineage",
        )

    if evidence.post_rebirth_paired_episodes < min_paired_episodes or evidence.independent_periods < min_independent_periods:
        return SuccessorPromotionFirewallDecision(
            "OBSERVE", Decimal("0.10"), False,
            "reborn successor lacks enough post-rebirth paired episodes or independent periods",
        )

    statistical_gates = (
        evidence.posterior_superiority >= min_posterior_superiority
        and evidence.balance_passed
        and evidence.selection_bias_clear
        and evidence.censoring_passed
        and evidence.cross_stratum_robustness_passed
        and evidence.temporal_robustness_passed
    )
    if not statistical_gates:
        return SuccessorPromotionFirewallDecision(
            "OBSERVE", Decimal("0.10"), False,
            "post-rebirth sample is mature but one or more statistical quality gates remain unresolved",
        )

    return SuccessorPromotionFirewallDecision(
        "ELIGIBLE_STANDARD_PIPELINE", Decimal("0.10"), True,
        "reborn successor passed probation; it may enter the normal SHADOW promotion pipeline, not live capital",
    )
