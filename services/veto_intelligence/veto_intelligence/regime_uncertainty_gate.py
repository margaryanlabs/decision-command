from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum

from .regime_hysteresis import RegimeHysteresisResult, RegimeObservationState


class RegimeUncertaintyAction(StrEnum):
    ALLOW = "ALLOW"
    REDUCE = "REDUCE"
    SHADOW_ONLY = "SHADOW_ONLY"
    HALT_NEW_RISK = "HALT_NEW_RISK"


@dataclass(frozen=True)
class RegimeUncertaintyDecision:
    action: RegimeUncertaintyAction
    risk_multiplier: Decimal
    reason_codes: tuple[str, ...]


def evaluate_regime_uncertainty(
    result: RegimeHysteresisResult,
    *,
    transition_risk_multiplier: Decimal = Decimal("0.35"),
) -> RegimeUncertaintyDecision:
    if not Decimal("0") <= transition_risk_multiplier <= Decimal("1"):
        raise ValueError("transition_risk_multiplier must be within 0..1")

    if result.state is RegimeObservationState.UNKNOWN:
        return RegimeUncertaintyDecision(
            RegimeUncertaintyAction.SHADOW_ONLY,
            Decimal("0"),
            ("REGIME_UNKNOWN",) + result.reason_codes,
        )

    if result.state is RegimeObservationState.TRANSITION:
        return RegimeUncertaintyDecision(
            RegimeUncertaintyAction.REDUCE,
            transition_risk_multiplier,
            ("REGIME_TRANSITION_UNCONFIRMED",) + result.reason_codes,
        )

    if result.active_regime is None:
        return RegimeUncertaintyDecision(
            RegimeUncertaintyAction.HALT_NEW_RISK,
            Decimal("0"),
            ("NO_ACTIVE_REGIME",),
        )

    return RegimeUncertaintyDecision(RegimeUncertaintyAction.ALLOW, Decimal("1"), ("REGIME_CONFIRMED",))
