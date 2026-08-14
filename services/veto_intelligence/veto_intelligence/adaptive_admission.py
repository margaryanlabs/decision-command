from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .adaptive_strategy_selector import StrategyChoice

RequestedMode = Literal["SCALP", "INTRADAY"]
AdaptiveAction = Literal["ALLOW", "MODIFY", "NO_TRADE"]
WalkForwardRole = Literal["CHAMPION", "CHALLENGER", "REJECTED", "INSUFFICIENT"]


@dataclass(frozen=True)
class AdaptiveAdmission:
    action: AdaptiveAction
    requested_mode: RequestedMode
    recommended_mode: RequestedMode | None
    confidence: Decimal
    reason: str
    walk_forward_role: WalkForwardRole | None = None

    def assert_new_risk_allowed(self, *, environment: str = "SHADOW") -> None:
        if self.action == "NO_TRADE":
            raise PermissionError(self.reason)
        if environment.upper() == "LIVE" and self.walk_forward_role != "CHAMPION":
            raise PermissionError("LIVE execution requires CHAMPION walk-forward status from independent evaluation.")


def evaluate_adaptive_admission(
    *,
    requested_mode: RequestedMode,
    choice: StrategyChoice,
    minimum_confidence: Decimal = Decimal("0.35"),
    walk_forward_role: WalkForwardRole | None = None,
    environment: str = "SHADOW",
) -> AdaptiveAdmission:
    """Convert adaptive evidence into a fail-closed trade admission decision.

    Adaptive evidence can only remove risk or change the trading horizon. It never
    authorizes more size, leverage or looser protective geometry. Live capital requires
    independent walk-forward CHAMPION status; challenger exploration is shadow-only.
    """
    env = environment.upper()
    if choice.choice == "NO_TRADE":
        return AdaptiveAdmission("NO_TRADE", requested_mode, None, choice.confidence, choice.reason, walk_forward_role)
    if choice.confidence < minimum_confidence:
        return AdaptiveAdmission(
            "NO_TRADE",
            requested_mode,
            None,
            choice.confidence,
            f"Adaptive evidence confidence {choice.confidence} is below {minimum_confidence}.",
            walk_forward_role,
        )
    if env == "LIVE" and walk_forward_role != "CHAMPION":
        return AdaptiveAdmission(
            "NO_TRADE",
            requested_mode,
            None,
            choice.confidence,
            "LIVE capital is blocked until the selected strategy is CHAMPION in independent walk-forward evaluation.",
            walk_forward_role,
        )
    if choice.choice == requested_mode:
        return AdaptiveAdmission(
            "ALLOW",
            requested_mode,
            requested_mode,
            choice.confidence,
            "Requested strategy matches the strongest regime-conditioned VETO evidence.",
            walk_forward_role,
        )
    return AdaptiveAdmission(
        "MODIFY",
        requested_mode,
        choice.choice,
        choice.confidence,
        f"Current evidence prefers {choice.choice} over requested {requested_mode}; horizon must be rebuilt before entry.",
        walk_forward_role,
    )
