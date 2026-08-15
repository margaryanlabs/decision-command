from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_resilience_comparative_proof import ComparativeResilienceProof
from .cross_asset_resilience_risk_migration import RiskMigrationAssessment

PostRedesignAction = Literal["READY_FOR_REVALIDATION", "RESEARCH_ONLY", "BLOCK"]


@dataclass(frozen=True)
class PostRedesignDecision:
    action: PostRedesignAction
    size_multiplier: Decimal
    reason: str


def post_redesign_architecture_gate(
    proof: ComparativeResilienceProof,
    migration: RiskMigrationAssessment,
    *,
    upstream_cap: Decimal,
) -> PostRedesignDecision:
    """Require both material paired improvement and no hidden risk migration.

    This gate never authorizes trading capital directly. A successful redesign only becomes
    eligible for the existing staged knowledge/strategy revalidation lifecycle.
    """
    cap = max(Decimal("0"), min(Decimal("1"), Decimal(upstream_cap)))
    if proof.state in {"FAIL", "INSUFFICIENT"}:
        return PostRedesignDecision("BLOCK", Decimal("0"), f"comparative proof {proof.state.lower()}")
    if migration.state in {"MIGRATED", "INSUFFICIENT"}:
        return PostRedesignDecision("BLOCK", Decimal("0"), f"risk migration {migration.state.lower()}")
    if proof.state == "WATCH":
        return PostRedesignDecision("RESEARCH_ONLY", min(cap, Decimal("0.01")), "redesign improved but comparative proof remains below material threshold")
    if proof.state == "PASS" and migration.state in {"STABLE", "IMPROVED"}:
        return PostRedesignDecision("READY_FOR_REVALIDATION", Decimal("0"), "material paired resilience improvement proven without hidden concentration migration")
    return PostRedesignDecision("BLOCK", Decimal("0"), "post-redesign evidence is not sufficient")
