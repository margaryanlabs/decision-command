from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_sequential_testing import SequentialTestingAssessment

SequentialPromotionState = Literal["BLOCK", "CONFIRM_ONLY", "STANDARD_SHADOW"]


@dataclass(frozen=True)
class SequentialPromotionDecision:
    state: SequentialPromotionState
    size_multiplier: Decimal
    may_enter_standard_shadow_governance: bool
    reason: str


def assess_sequential_promotion(
    assessment: SequentialTestingAssessment,
    *,
    upstream_size_cap: Decimal,
) -> SequentialPromotionDecision:
    """Convert sequential evidence into a fail-closed SHADOW promotion allowance.

    Early sequential wins never enter the standard promotion path directly. They are
    confirmation-only until the final preregistered look is reached. This gate can only
    preserve or reduce upstream allowance; it can never increase it.
    """
    upstream = max(Decimal("0"), Decimal(upstream_size_cap))
    if assessment.state in {"INVALID", "EXHAUSTED"}:
        return SequentialPromotionDecision(
            "BLOCK", Decimal("0"), False,
            "sequential evidence is invalid or exhausted without a qualifying boundary crossing",
        )
    if assessment.state == "CONTINUE":
        return SequentialPromotionDecision(
            "BLOCK", Decimal("0"), False,
            "experiment remains in sequential collection and cannot enter promotion governance yet",
        )
    if assessment.early_stop:
        return SequentialPromotionDecision(
            "CONFIRM_ONLY", min(upstream, Decimal("0.02")), False,
            "early boundary crossing is confirmation-only; continue to the final preregistered look before standard SHADOW governance",
        )
    return SequentialPromotionDecision(
        "STANDARD_SHADOW", min(upstream, Decimal("0.05")), True,
        "final preregistered look crossed the sequential boundary; standard SHADOW governance may continue",
    )
