from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .adaptive_strategy_selector import StrategyChoice

RequestedMode = Literal["SCALP", "INTRADAY"]
AdaptiveAction = Literal["ALLOW", "MODIFY", "NO_TRADE"]


@dataclass(frozen=True)
class AdaptiveAdmission:
    action: AdaptiveAction
    requested_mode: RequestedMode
    recommended_mode: RequestedMode | None
    confidence: Decimal
    reason: str

    def assert_new_risk_allowed(self) -> None:
        if self.action == "NO_TRADE":
            raise PermissionError(self.reason)


def evaluate_adaptive_admission(
    *,
    requested_mode: RequestedMode,
    choice: StrategyChoice,
    minimum_confidence: Decimal = Decimal("0.35"),
) -> AdaptiveAdmission:
    """Convert adaptive evidence into a fail-closed trade admission decision.

    Adaptive evidence can only remove risk or change the trading horizon. It never
    authorizes more size, leverage or looser protective geometry.
    """
    if choice.choice == "NO_TRADE":
        return AdaptiveAdmission("NO_TRADE", requested_mode, None, choice.confidence, choice.reason)
    if choice.confidence < minimum_confidence:
        return AdaptiveAdmission(
            "NO_TRADE",
            requested_mode,
            None,
            choice.confidence,
            f"Adaptive evidence confidence {choice.confidence} is below {minimum_confidence}.",
        )
    if choice.choice == requested_mode:
        return AdaptiveAdmission(
            "ALLOW",
            requested_mode,
            requested_mode,
            choice.confidence,
            "Requested strategy matches the strongest regime-conditioned VETO evidence.",
        )
    return AdaptiveAdmission(
        "MODIFY",
        requested_mode,
        choice.choice,
        choice.confidence,
        f"Current evidence prefers {choice.choice} over requested {requested_mode}; horizon must be rebuilt before entry.",
    )
