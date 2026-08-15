from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_context_retirement import ContextRetirementAssessment
from .cross_asset_rebirth_provenance import RebirthProvenanceAssessment

Action = Literal["ALLOW_REBIRTH", "RESEARCH_ONLY", "BLOCK"]


@dataclass(frozen=True)
class RebirthProvenanceDecision:
    action: Action
    size_multiplier: Decimal
    reason: str


def apply_rebirth_provenance_gate(
    retirement: ContextRetirementAssessment,
    provenance: RebirthProvenanceAssessment,
) -> RebirthProvenanceDecision:
    """Prevent a tombstoned context from laundering old outcomes into a new lineage."""
    if retirement.state in {"RETIRED", "RETIRE_CANDIDATE", "ACTIVE"}:
        return RebirthProvenanceDecision(
            "BLOCK" if retirement.state == "RETIRED" else "RESEARCH_ONLY",
            Decimal("0"),
            f"context retirement state {retirement.state.lower()} is not eligible for successor rebirth",
        )

    if provenance.state == "CONTAMINATED":
        return RebirthProvenanceDecision(
            "BLOCK", Decimal("0"), "successor evidence is contaminated; rebirth is revoked",
        )
    if provenance.state == "INSUFFICIENT":
        return RebirthProvenanceDecision(
            "RESEARCH_ONLY", Decimal("0"), "successor evidence is clean but not yet sufficiently independent",
        )

    if retirement.state != "REBORN_SHADOW":
        return RebirthProvenanceDecision(
            "RESEARCH_ONLY", Decimal("0"), "retirement lifecycle has not yet reached reborn SHADOW state",
        )

    return RebirthProvenanceDecision(
        "ALLOW_REBIRTH",
        min(Decimal("0.10"), retirement.size_multiplier),
        "clean successor-lineage provenance confirms bounded SHADOW rebirth",
    )
