from __future__ import annotations

import os
from dataclasses import dataclass
from enum import StrEnum
from typing import Protocol, TypeVar

from .trading_profile import TradingRiskProfile, load_trading_risk_profile


DERIVATIVES_POLICY_VERSION = "derivatives-policy-v1"
HARD_MAX_LEVERAGE = 20.0
HARD_MIN_LIQUIDATION_BUFFER_PCT = 5.0


class InstrumentMode(StrEnum):
    SPOT = "SPOT"
    PERPETUAL = "PERPETUAL"
    AUTO = "AUTO"


class MarginMode(StrEnum):
    ISOLATED = "ISOLATED"
    CROSS = "CROSS"


class PositionMode(StrEnum):
    ONE_WAY = "ONE_WAY"
    HEDGE = "HEDGE"


@dataclass(frozen=True, slots=True)
class DerivativesPolicy:
    instrument_mode: InstrumentMode
    margin_mode: MarginMode
    position_mode: PositionMode
    target_leverage: float
    maximum_leverage: float
    minimum_liquidation_buffer_pct: float
    maximum_abs_funding_rate_bps: float
    maximum_margin_utilization_pct: float
    allow_cross_margin: bool
    reduce_only_exits_required: bool = True
    version: str = DERIVATIVES_POLICY_VERSION

    def __post_init__(self) -> None:
        if not 1.0 <= self.target_leverage <= HARD_MAX_LEVERAGE:
            raise ValueError(f"target_leverage must be between 1x and {HARD_MAX_LEVERAGE:g}x")
        if not 1.0 <= self.maximum_leverage <= HARD_MAX_LEVERAGE:
            raise ValueError(f"maximum_leverage must be between 1x and {HARD_MAX_LEVERAGE:g}x")
        if self.target_leverage > self.maximum_leverage:
            raise ValueError("target_leverage cannot exceed maximum_leverage")
        if not HARD_MIN_LIQUIDATION_BUFFER_PCT <= self.minimum_liquidation_buffer_pct < 100:
            raise ValueError(
                f"minimum_liquidation_buffer_pct must be at least {HARD_MIN_LIQUIDATION_BUFFER_PCT:g}%"
            )
        if self.maximum_abs_funding_rate_bps < 0:
            raise ValueError("maximum_abs_funding_rate_bps cannot be negative")
        if not 0 < self.maximum_margin_utilization_pct <= 100:
            raise ValueError("maximum_margin_utilization_pct must be in (0, 100]")
        if self.margin_mode is MarginMode.CROSS and not self.allow_cross_margin:
            raise ValueError("CROSS margin requires allow_cross_margin=true")
        if self.instrument_mode is InstrumentMode.SPOT:
            if self.target_leverage != 1.0 or self.maximum_leverage != 1.0:
                raise ValueError("SPOT mode must use 1x leverage")
            if self.margin_mode is MarginMode.CROSS:
                raise ValueError("SPOT mode cannot use CROSS derivatives margin")


STANDARD_DERIVATIVES = DerivativesPolicy(
    instrument_mode=InstrumentMode.PERPETUAL,
    margin_mode=MarginMode.ISOLATED,
    position_mode=PositionMode.ONE_WAY,
    target_leverage=3.0,
    maximum_leverage=5.0,
    minimum_liquidation_buffer_pct=15.0,
    maximum_abs_funding_rate_bps=5.0,
    maximum_margin_utilization_pct=35.0,
    allow_cross_margin=False,
)

AGGRESSIVE_DERIVATIVES = DerivativesPolicy(
    instrument_mode=InstrumentMode.PERPETUAL,
    margin_mode=MarginMode.ISOLATED,
    position_mode=PositionMode.ONE_WAY,
    target_leverage=5.0,
    maximum_leverage=8.0,
    minimum_liquidation_buffer_pct=10.0,
    maximum_abs_funding_rate_bps=10.0,
    maximum_margin_utilization_pct=50.0,
    allow_cross_margin=False,
)


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise RuntimeError(f"{name} must be a boolean value")


def _enum_env(name: str, enum_type, default):
    raw = (os.getenv(name) or default.value).strip().upper()
    try:
        return enum_type(raw)
    except ValueError as exc:
        allowed = ", ".join(item.value for item in enum_type)
        raise RuntimeError(f"{name} must be one of: {allowed}") from exc


def derivatives_defaults(profile: TradingRiskProfile) -> DerivativesPolicy:
    return AGGRESSIVE_DERIVATIVES if profile is TradingRiskProfile.AGGRESSIVE else STANDARD_DERIVATIVES


def load_derivatives_policy(
    profile: TradingRiskProfile | None = None,
) -> DerivativesPolicy:
    selected_profile = profile or load_trading_risk_profile()
    defaults = derivatives_defaults(selected_profile)
    instrument_mode = _enum_env("VETO_INSTRUMENT_MODE", InstrumentMode, defaults.instrument_mode)
    allow_cross = _env_bool("VETO_ALLOW_CROSS_MARGIN", defaults.allow_cross_margin)
    margin_mode = _enum_env("VETO_MARGIN_MODE", MarginMode, defaults.margin_mode)
    position_mode = _enum_env("VETO_POSITION_MODE", PositionMode, defaults.position_mode)

    try:
        target_leverage = float(os.getenv("VETO_TARGET_LEVERAGE", str(defaults.target_leverage)))
        maximum_leverage = float(os.getenv("VETO_MAX_LEVERAGE", str(defaults.maximum_leverage)))
        minimum_liquidation_buffer_pct = float(
            os.getenv(
                "VETO_MIN_LIQUIDATION_BUFFER_PCT",
                str(defaults.minimum_liquidation_buffer_pct),
            )
        )
        maximum_abs_funding_rate_bps = float(
            os.getenv(
                "VETO_MAX_ABS_FUNDING_RATE_BPS",
                str(defaults.maximum_abs_funding_rate_bps),
            )
        )
        maximum_margin_utilization_pct = float(
            os.getenv(
                "VETO_MAX_MARGIN_UTILIZATION_PCT",
                str(defaults.maximum_margin_utilization_pct),
            )
        )
    except ValueError as exc:
        raise RuntimeError("VETO derivatives numeric policy values are invalid") from exc

    if instrument_mode is InstrumentMode.SPOT:
        target_leverage = 1.0
        maximum_leverage = 1.0
        margin_mode = MarginMode.ISOLATED
        allow_cross = False

    try:
        return DerivativesPolicy(
            instrument_mode=instrument_mode,
            margin_mode=margin_mode,
            position_mode=position_mode,
            target_leverage=target_leverage,
            maximum_leverage=maximum_leverage,
            minimum_liquidation_buffer_pct=minimum_liquidation_buffer_pct,
            maximum_abs_funding_rate_bps=maximum_abs_funding_rate_bps,
            maximum_margin_utilization_pct=maximum_margin_utilization_pct,
            allow_cross_margin=allow_cross,
            reduce_only_exits_required=True,
        )
    except ValueError as exc:
        raise RuntimeError(f"invalid VETO derivatives policy: {exc}") from exc


def estimated_liquidation_buffer_pct(leverage: float) -> float:
    """Conservative exchange-agnostic distance proxy, not an exchange liquidation price.

    Exact liquidation depends on maintenance margin tiers, fees and account state.
    VETO uses this only as a preflight safety floor; live adapters must replace it
    with venue-native liquidation evidence before any money authority is allowed.
    """
    if leverage < 1:
        raise ValueError("leverage must be at least 1x")
    return max(0.0, round(100.0 / leverage - 1.0, 3))


def required_initial_margin_usd(notional_usd: float, leverage: float) -> float:
    if notional_usd < 0:
        raise ValueError("notional_usd cannot be negative")
    if leverage < 1:
        raise ValueError("leverage must be at least 1x")
    return round(notional_usd / leverage, 2)


def funding_rate_bps(raw_rate: float) -> float:
    return float(raw_rate) * 10_000.0


class _VenueLike(Protocol):
    market_type: str
    funding: float


VenueT = TypeVar("VenueT", bound=_VenueLike)


def select_venues_for_policy(rows: list[VenueT], policy: DerivativesPolicy) -> list[VenueT]:
    """Keep only venues matching the requested instrument and funding boundary."""
    selected: list[VenueT] = []
    for row in rows:
        market_type = str(row.market_type).lower()
        if policy.instrument_mode is InstrumentMode.SPOT:
            if market_type != "spot":
                continue
        elif policy.instrument_mode is InstrumentMode.PERPETUAL:
            if market_type not in {"perpetual", "future", "futures", "swap"}:
                continue
            if abs(funding_rate_bps(row.funding)) > policy.maximum_abs_funding_rate_bps:
                continue
        else:
            # AUTO prefers derivative venues whenever leverage is above 1x;
            # otherwise it permits either observed spot or perpetual liquidity.
            if policy.target_leverage > 1:
                if market_type not in {"perpetual", "future", "futures", "swap"}:
                    continue
                if abs(funding_rate_bps(row.funding)) > policy.maximum_abs_funding_rate_bps:
                    continue
            elif market_type not in {"spot", "perpetual", "future", "futures", "swap"}:
                continue
        selected.append(row)
    return selected


def validate_requested_leverage(
    *,
    leverage: float,
    policy: DerivativesPolicy,
    funding_bps: float | None = None,
) -> tuple[bool, tuple[str, ...], float]:
    reasons: list[str] = []
    if leverage < 1:
        reasons.append("LEVERAGE_BELOW_1X")
    if leverage > policy.maximum_leverage:
        reasons.append("LEVERAGE_ABOVE_SERVER_POLICY")
    if policy.instrument_mode is InstrumentMode.SPOT and leverage != 1:
        reasons.append("SPOT_REQUIRES_1X")
    liquidation_buffer = estimated_liquidation_buffer_pct(max(1.0, leverage))
    if liquidation_buffer < policy.minimum_liquidation_buffer_pct:
        reasons.append("LIQUIDATION_BUFFER_BELOW_POLICY")
    if funding_bps is not None and abs(funding_bps) > policy.maximum_abs_funding_rate_bps:
        reasons.append("FUNDING_RATE_ABOVE_POLICY")
    return not reasons, tuple(reasons), liquidation_buffer
