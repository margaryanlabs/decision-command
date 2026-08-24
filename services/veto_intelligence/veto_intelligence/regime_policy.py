from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .regime_model_governance import MarketRegime, RegimeAuthority


class RegimePolicyCap(StrEnum):
    SHADOW_ONLY = "SHADOW_ONLY"
    ASSISTED_MAX = "ASSISTED_MAX"
    LIVE_CANARY_MAX = "LIVE_CANARY_MAX"


DEFAULT_REGIME_POLICY: dict[MarketRegime, RegimePolicyCap] = {
    MarketRegime.TREND: RegimePolicyCap.LIVE_CANARY_MAX,
    MarketRegime.RANGE: RegimePolicyCap.LIVE_CANARY_MAX,
    MarketRegime.EVENT: RegimePolicyCap.ASSISTED_MAX,
    MarketRegime.CRISIS: RegimePolicyCap.ASSISTED_MAX,
    MarketRegime.LIQUIDITY_STRESS: RegimePolicyCap.SHADOW_ONLY,
}


@dataclass(frozen=True)
class RegimePolicyDecision:
    regime: MarketRegime
    requested: RegimeAuthority
    allowed: RegimeAuthority
    capped: bool
    reason_codes: tuple[str, ...]


def apply_regime_policy(
    *,
    regime: MarketRegime,
    requested: RegimeAuthority,
    policy: dict[MarketRegime, RegimePolicyCap] | None = None,
) -> RegimePolicyDecision:
    selected = policy or DEFAULT_REGIME_POLICY
    if regime not in selected:
        return RegimePolicyDecision(
            regime,
            requested,
            RegimeAuthority.SHADOW_ONLY,
            True,
            ("REGIME_POLICY_MISSING_FAIL_CLOSED",),
        )

    cap = selected[regime]
    if cap is RegimePolicyCap.SHADOW_ONLY and requested is not RegimeAuthority.BLOCKED:
        return RegimePolicyDecision(regime, requested, RegimeAuthority.SHADOW_ONLY, requested is not RegimeAuthority.SHADOW_ONLY, ("REGIME_POLICY_SHADOW_CAP",))
    if cap is RegimePolicyCap.ASSISTED_MAX and requested is RegimeAuthority.LIVE_CANARY:
        return RegimePolicyDecision(regime, requested, RegimeAuthority.ASSISTED, True, ("REGIME_POLICY_ASSISTED_CAP",))
    return RegimePolicyDecision(regime, requested, requested, False, ())
