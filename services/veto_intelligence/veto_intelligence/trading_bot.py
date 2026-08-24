from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


TRADING_BOT_VERSION = "trading-bot-core-v1"


class TradeSide(StrEnum):
    LONG = "LONG"
    SHORT = "SHORT"


class BotAction(StrEnum):
    ENTER = "ENTER"
    WAIT = "WAIT"
    REDUCE = "REDUCE"
    EXIT = "EXIT"
    VETO = "VETO"


@dataclass(slots=True, frozen=True)
class BotRiskPolicy:
    risk_per_trade_pct: float = 0.005
    maximum_risk_per_trade_pct: float = 0.01
    maximum_daily_loss_pct: float = 0.025
    maximum_drawdown_pct: float = 0.08
    maximum_gross_leverage: float = 3.0
    maximum_position_notional_pct: float = 0.35
    maximum_execution_cost_bps: float = 20.0
    minimum_data_quality: float = 72.0
    minimum_confidence: float = 0.58
    minimum_reward_to_risk: float = 1.5
    volatility_soft_cap_pct: float = 0.035
    volatility_hard_cap_pct: float = 0.07


@dataclass(slots=True, frozen=True)
class BotAccountState:
    equity_usd: float
    daily_pnl_usd: float
    peak_equity_usd: float
    gross_notional_usd: float


@dataclass(slots=True, frozen=True)
class BotMarketState:
    price: float
    atr: float
    volatility_pct: float
    data_quality_score: float
    venue_health_score: float
    execution_cost_bps: float
    fill_ratio: float
    event_wait_required: bool
    regime_alignment: float


@dataclass(slots=True, frozen=True)
class BotDecisionInput:
    decision: BotAction
    side: TradeSide
    confidence: float
    invalidation_price: float | None = None
    preferred_entry_price: float | None = None
    thesis_ttl_minutes: int = 240


@dataclass(slots=True, frozen=True)
class TradePlan:
    action: BotAction
    side: TradeSide
    entry_price: float | None
    entry_zone_low: float | None
    entry_zone_high: float | None
    stop_price: float | None
    take_profit_1: float | None
    take_profit_2: float | None
    take_profit_3: float | None
    risk_budget_usd: float
    notional_usd: float
    leverage: float
    reward_to_risk_1: float | None
    reasons: tuple[str, ...]
    version: str = TRADING_BOT_VERSION


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _side_sign(side: TradeSide) -> float:
    return 1.0 if side is TradeSide.LONG else -1.0


def _drawdown_pct(account: BotAccountState) -> float:
    if account.peak_equity_usd <= 0:
        return 0.0
    return max(0.0, (account.peak_equity_usd - account.equity_usd) / account.peak_equity_usd)


def _risk_multiplier(
    *,
    confidence: float,
    regime_alignment: float,
    volatility_pct: float,
    drawdown_pct: float,
    policy: BotRiskPolicy,
) -> float:
    confidence_component = _clamp((confidence - policy.minimum_confidence) / 0.30, 0.0, 1.0)
    regime_component = _clamp(regime_alignment, 0.0, 1.0)

    if volatility_pct >= policy.volatility_hard_cap_pct:
        volatility_component = 0.0
    elif volatility_pct <= policy.volatility_soft_cap_pct:
        volatility_component = 1.0
    else:
        span = policy.volatility_hard_cap_pct - policy.volatility_soft_cap_pct
        volatility_component = 1.0 - (
            (volatility_pct - policy.volatility_soft_cap_pct) / max(span, 1e-9)
        )

    drawdown_component = 1.0
    if policy.maximum_drawdown_pct > 0:
        drawdown_component = _clamp(
            1.0 - (drawdown_pct / policy.maximum_drawdown_pct), 0.0, 1.0
        )

    return _clamp(
        0.35
        + 0.25 * confidence_component
        + 0.20 * regime_component
        + 0.10 * volatility_component
        + 0.10 * drawdown_component,
        0.0,
        1.0,
    )


def _default_stop_price(side: TradeSide, entry: float, atr: float) -> float:
    distance = max(atr * 1.6, entry * 0.0035)
    return entry - distance if side is TradeSide.LONG else entry + distance


def _risk_distance(entry: float, stop: float) -> float:
    return abs(entry - stop) / entry if entry > 0 else 0.0


def _targets(side: TradeSide, entry: float, stop: float) -> tuple[float, float, float]:
    one_r = abs(entry - stop)
    sign = _side_sign(side)
    return (
        entry + sign * one_r * 1.5,
        entry + sign * one_r * 2.25,
        entry + sign * one_r * 3.25,
    )


def build_trade_plan(
    decision: BotDecisionInput,
    market: BotMarketState,
    account: BotAccountState,
    *,
    policy: BotRiskPolicy | None = None,
) -> TradePlan:
    policy = policy or BotRiskPolicy()
    reasons: list[str] = []

    if account.equity_usd <= 0:
        raise ValueError("Account equity must be positive")
    if market.price <= 0:
        raise ValueError("Market price must be positive")
    if market.atr < 0:
        raise ValueError("ATR cannot be negative")

    drawdown = _drawdown_pct(account)
    daily_loss_pct = max(0.0, -account.daily_pnl_usd / account.equity_usd)

    hard_vetoes: list[str] = []
    if decision.decision is not BotAction.ENTER:
        hard_vetoes.append(f"DECISION_{decision.decision}")
    if decision.confidence < policy.minimum_confidence:
        hard_vetoes.append("CONFIDENCE_BELOW_POLICY")
    if market.data_quality_score < policy.minimum_data_quality:
        hard_vetoes.append("DATA_QUALITY_BELOW_POLICY")
    if market.venue_health_score < policy.minimum_data_quality:
        hard_vetoes.append("VENUE_HEALTH_BELOW_POLICY")
    if market.execution_cost_bps > policy.maximum_execution_cost_bps:
        hard_vetoes.append("EXECUTION_COST_TOO_HIGH")
    if market.fill_ratio < 0.99:
        hard_vetoes.append("INSUFFICIENT_FILL_CAPACITY")
    if market.event_wait_required:
        hard_vetoes.append("EVENT_RISK_WINDOW")
    if market.volatility_pct >= policy.volatility_hard_cap_pct:
        hard_vetoes.append("VOLATILITY_HARD_CAP")
    if daily_loss_pct >= policy.maximum_daily_loss_pct:
        hard_vetoes.append("DAILY_LOSS_KILL_SWITCH")
    if drawdown >= policy.maximum_drawdown_pct:
        hard_vetoes.append("DRAWDOWN_KILL_SWITCH")

    entry = decision.preferred_entry_price or market.price
    stop = decision.invalidation_price or _default_stop_price(decision.side, entry, market.atr)

    if decision.side is TradeSide.LONG and stop >= entry:
        hard_vetoes.append("INVALID_LONG_STOP")
    if decision.side is TradeSide.SHORT and stop <= entry:
        hard_vetoes.append("INVALID_SHORT_STOP")

    risk_distance = _risk_distance(entry, stop)
    if risk_distance <= 0:
        hard_vetoes.append("ZERO_RISK_DISTANCE")

    if hard_vetoes:
        reasons.extend(hard_vetoes)
        return TradePlan(
            action=BotAction.VETO,
            side=decision.side,
            entry_price=None,
            entry_zone_low=None,
            entry_zone_high=None,
            stop_price=None,
            take_profit_1=None,
            take_profit_2=None,
            take_profit_3=None,
            risk_budget_usd=0.0,
            notional_usd=0.0,
            leverage=0.0,
            reward_to_risk_1=None,
            reasons=tuple(reasons),
        )

    multiplier = _risk_multiplier(
        confidence=decision.confidence,
        regime_alignment=market.regime_alignment,
        volatility_pct=market.volatility_pct,
        drawdown_pct=drawdown,
        policy=policy,
    )
    base_risk_pct = min(policy.risk_per_trade_pct, policy.maximum_risk_per_trade_pct)
    risk_budget = account.equity_usd * base_risk_pct * multiplier

    notional_by_stop = risk_budget / max(risk_distance, 1e-9)
    notional_cap = account.equity_usd * policy.maximum_position_notional_pct
    leverage_headroom = max(
        0.0, account.equity_usd * policy.maximum_gross_leverage - account.gross_notional_usd
    )
    notional = min(notional_by_stop, notional_cap, leverage_headroom)

    if notional <= 0:
        return TradePlan(
            action=BotAction.VETO,
            side=decision.side,
            entry_price=None,
            entry_zone_low=None,
            entry_zone_high=None,
            stop_price=None,
            take_profit_1=None,
            take_profit_2=None,
            take_profit_3=None,
            risk_budget_usd=0.0,
            notional_usd=0.0,
            leverage=0.0,
            reward_to_risk_1=None,
            reasons=("NO_LEVERAGE_HEADROOM",),
        )

    tp1, tp2, tp3 = _targets(decision.side, entry, stop)
    reward_to_risk_1 = abs(tp1 - entry) / max(abs(entry - stop), 1e-9)
    if reward_to_risk_1 < policy.minimum_reward_to_risk:
        return TradePlan(
            action=BotAction.VETO,
            side=decision.side,
            entry_price=None,
            entry_zone_low=None,
            entry_zone_high=None,
            stop_price=None,
            take_profit_1=None,
            take_profit_2=None,
            take_profit_3=None,
            risk_budget_usd=0.0,
            notional_usd=0.0,
            leverage=0.0,
            reward_to_risk_1=reward_to_risk_1,
            reasons=("REWARD_TO_RISK_BELOW_POLICY",),
        )

    zone_half_width = max(market.atr * 0.15, entry * 0.0005)
    leverage = min(policy.maximum_gross_leverage, notional / account.equity_usd)

    if multiplier < 0.55:
        reasons.append("RISK_REDUCED_BY_CONFIDENCE_REGIME_VOLATILITY_OR_DRAWDOWN")
    if notional < notional_by_stop:
        reasons.append("NOTIONAL_CAPPED_BY_PORTFOLIO_LIMITS")

    return TradePlan(
        action=BotAction.ENTER,
        side=decision.side,
        entry_price=round(entry, 8),
        entry_zone_low=round(entry - zone_half_width, 8),
        entry_zone_high=round(entry + zone_half_width, 8),
        stop_price=round(stop, 8),
        take_profit_1=round(tp1, 8),
        take_profit_2=round(tp2, 8),
        take_profit_3=round(tp3, 8),
        risk_budget_usd=round(risk_budget, 2),
        notional_usd=round(notional, 2),
        leverage=round(leverage, 4),
        reward_to_risk_1=round(reward_to_risk_1, 4),
        reasons=tuple(reasons),
    )
