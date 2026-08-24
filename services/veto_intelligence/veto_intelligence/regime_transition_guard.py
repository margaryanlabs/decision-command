from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum

from .regime_model_governance import MarketRegime, RegimeAuthority, RegimeProofAssessment


class TransitionAction(StrEnum):
    KEEP = "KEEP"
    REDUCE = "REDUCE"
    SHADOW_ONLY = "SHADOW_ONLY"
    HALT_NEW_RISK = "HALT_NEW_RISK"


@dataclass(frozen=True)
class RegimeTransitionDecision:
    from_regime: MarketRegime
    to_regime: MarketRegime
    action: TransitionAction
    risk_multiplier: Decimal
    reason_codes: tuple[str, ...]


def evaluate_regime_transition(
    *,
    from_regime: MarketRegime,
    to_regime: MarketRegime,
    target_assessment: RegimeProofAssessment | None,
) -> RegimeTransitionDecision:
    if from_regime is to_regime:
        return RegimeTransitionDecision(from_regime, to_regime, TransitionAction.KEEP, Decimal("1"), ())

    if target_assessment is None:
        return RegimeTransitionDecision(
            from_regime,
            to_regime,
            TransitionAction.SHADOW_ONLY,
            Decimal("0"),
            ("TARGET_REGIME_UNPROVEN",),
        )
    if target_assessment.regime is not to_regime:
        raise ValueError("target assessment regime mismatch")

    if target_assessment.authority is RegimeAuthority.BLOCKED:
        return RegimeTransitionDecision(
            from_regime,
            to_regime,
            TransitionAction.HALT_NEW_RISK,
            Decimal("0"),
            ("TARGET_REGIME_BLOCKED",),
        )
    if target_assessment.authority is RegimeAuthority.SHADOW_ONLY:
        return RegimeTransitionDecision(
            from_regime,
            to_regime,
            TransitionAction.SHADOW_ONLY,
            Decimal("0"),
            ("TARGET_REGIME_SHADOW_ONLY",),
        )
    if target_assessment.authority is RegimeAuthority.ASSISTED:
        return RegimeTransitionDecision(
            from_regime,
            to_regime,
            TransitionAction.REDUCE,
            Decimal("0.50"),
            ("REGIME_CHANGED_ASSISTED_ONLY",),
        )

    return RegimeTransitionDecision(
        from_regime,
        to_regime,
        TransitionAction.REDUCE,
        Decimal("0.75"),
        ("REGIME_CHANGED_REVALIDATE_LIVE_CANARY",),
    )
