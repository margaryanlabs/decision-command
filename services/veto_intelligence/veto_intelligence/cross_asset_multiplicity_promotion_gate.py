from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_experiment_family_registry import RegisteredExperimentFamily
from .cross_asset_experiment_multiplicity import MultiplicityAssessment

GateState = Literal["ALLOW", "REDUCE", "BLOCK"]


@dataclass(frozen=True)
class MultiplicityPromotionDecision:
    state: GateState
    size_multiplier: Decimal
    may_continue_promotion: bool
    reason: str


def assess_multiplicity_promotion(
    family: RegisteredExperimentFamily,
    multiplicity: MultiplicityAssessment,
) -> MultiplicityPromotionDecision:
    """Require preregistration and family-level FDR before any successor promotion can continue."""
    if family.state != "FROZEN":
        return MultiplicityPromotionDecision(
            "BLOCK", Decimal("0"), False,
            "experiment family is not frozen against post-hoc hypothesis changes",
        )
    if multiplicity.family_id != family.family_id:
        return MultiplicityPromotionDecision(
            "BLOCK", Decimal("0"), False,
            "multiplicity assessment does not belong to the preregistered experiment family",
        )
    if multiplicity.state == "BLOCK" or multiplicity.discoveries <= 0:
        return MultiplicityPromotionDecision(
            "BLOCK", Decimal("0"), False,
            "no material hypothesis survives family-level multiplicity control",
        )
    if multiplicity.state == "WATCH":
        return MultiplicityPromotionDecision(
            "REDUCE", Decimal("0.025"), False,
            "FDR discovery exists but search budget is nearly exhausted; tiny SHADOW confirmation only",
        )
    return MultiplicityPromotionDecision(
        "ALLOW", Decimal("0.05"), True,
        "preregistered family contains at least one material FDR-controlled discovery; standard SHADOW governance may continue",
    )
