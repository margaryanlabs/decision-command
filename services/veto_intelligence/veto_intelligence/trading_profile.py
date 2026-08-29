from __future__ import annotations

import os
from dataclasses import dataclass
from enum import StrEnum


TRADING_PROFILE_VERSION = "trading-profile-v1"


class TradingRiskProfile(StrEnum):
    STANDARD = "STANDARD"
    AGGRESSIVE = "AGGRESSIVE"


@dataclass(frozen=True, slots=True)
class TradingProfileLimits:
    maximum_order_notional_usd: float
    maximum_daily_notional_usd: float
    minimum_decision_confidence: float
    maximum_execution_cost_bps: float
    minimum_fill_ratio: float


STANDARD_LIMITS = TradingProfileLimits(
    maximum_order_notional_usd=1_000.0,
    maximum_daily_notional_usd=5_000.0,
    minimum_decision_confidence=70.0,
    maximum_execution_cost_bps=15.0,
    minimum_fill_ratio=0.99,
)

# Reasonably aggressive, not reckless. This profile increases capital velocity
# and tolerates slightly more execution friction, while preserving every
# upstream admission/safety/portfolio/reconciliation gate and all kill switches.
AGGRESSIVE_LIMITS = TradingProfileLimits(
    maximum_order_notional_usd=2_000.0,
    maximum_daily_notional_usd=15_000.0,
    minimum_decision_confidence=68.0,
    maximum_execution_cost_bps=20.0,
    minimum_fill_ratio=0.97,
)


def load_trading_risk_profile() -> TradingRiskProfile:
    raw = (os.getenv("VETO_TRADING_PROFILE") or TradingRiskProfile.STANDARD.value).strip().upper()
    try:
        return TradingRiskProfile(raw)
    except ValueError as exc:
        allowed = ", ".join(item.value for item in TradingRiskProfile)
        raise RuntimeError(f"VETO_TRADING_PROFILE must be one of: {allowed}") from exc


def profile_limits(profile: TradingRiskProfile) -> TradingProfileLimits:
    if profile is TradingRiskProfile.AGGRESSIVE:
        return AGGRESSIVE_LIMITS
    return STANDARD_LIMITS


def load_profiled_numeric_policy(
    profile: TradingRiskProfile | None = None,
) -> tuple[TradingRiskProfile, TradingProfileLimits]:
    selected = profile or load_trading_risk_profile()
    defaults = profile_limits(selected)
    try:
        resolved = TradingProfileLimits(
            maximum_order_notional_usd=float(
                os.getenv("VETO_MAX_ORDER_NOTIONAL_USD", str(defaults.maximum_order_notional_usd))
            ),
            maximum_daily_notional_usd=float(
                os.getenv("VETO_MAX_DAILY_NOTIONAL_USD", str(defaults.maximum_daily_notional_usd))
            ),
            minimum_decision_confidence=float(
                os.getenv("VETO_MIN_EXECUTION_CONFIDENCE", str(defaults.minimum_decision_confidence))
            ),
            maximum_execution_cost_bps=float(
                os.getenv("VETO_MAX_EXECUTION_COST_BPS", str(defaults.maximum_execution_cost_bps))
            ),
            minimum_fill_ratio=float(
                os.getenv("VETO_MIN_FILL_RATIO", str(defaults.minimum_fill_ratio))
            ),
        )
    except ValueError as exc:
        raise RuntimeError("VETO profiled numeric policy values are invalid") from exc
    return selected, resolved
