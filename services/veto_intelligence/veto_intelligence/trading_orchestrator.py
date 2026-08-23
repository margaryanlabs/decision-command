from __future__ import annotations

from dataclasses import replace

from .capital_governor import CapitalDirective, CapitalMode
from .paper_broker import PaperBroker, PaperOrder
from .trading_bot import (
    BotAccountState,
    BotAction,
    BotDecisionInput,
    BotMarketState,
    BotRiskPolicy,
    TradePlan,
    build_trade_plan,
)


ORCHESTRATOR_VERSION = "trading-orchestrator-v1"


def build_governed_trade_plan(
    decision: BotDecisionInput,
    market: BotMarketState,
    account: BotAccountState,
    capital: CapitalDirective,
    *,
    policy: BotRiskPolicy | None = None,
) -> TradePlan:
    if capital.mode is CapitalMode.HALTED or not capital.allow_new_entries:
        base = build_trade_plan(decision, market, account, policy=policy)
        return replace(
            base,
            action=BotAction.VETO,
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
            reasons=tuple(dict.fromkeys((*base.reasons, *capital.reason_codes, "CAPITAL_GOVERNOR_HALTED"))),
        )

    base = build_trade_plan(decision, market, account, policy=policy)
    if base.notional_usd <= 0:
        return base

    multiplier = max(0.0, min(1.0, capital.risk_multiplier))
    return replace(
        base,
        risk_budget_usd=round(base.risk_budget_usd * multiplier, 2),
        notional_usd=round(base.notional_usd * multiplier, 2),
        leverage=round(base.leverage * multiplier, 4),
        reasons=tuple(dict.fromkeys((*base.reasons, *capital.reason_codes))),
    )


def execute_paper_plan(
    broker: PaperBroker,
    plan: TradePlan,
    *,
    decision_id: str,
    leg: int,
    market_price: float,
    available_notional_usd: float,
    slippage_bps: float | None = None,
) -> PaperOrder:
    if not decision_id:
        raise ValueError("decision_id is required for idempotent execution")
    if leg < 1:
        raise ValueError("leg must be >= 1")
    client_order_id = f"{decision_id}:entry:{leg}"
    return broker.submit_market(
        plan,
        client_order_id=client_order_id,
        market_price=market_price,
        available_notional_usd=available_notional_usd,
        slippage_bps=slippage_bps,
    )
