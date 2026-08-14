from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .execution_costs import CostAssumptions, estimate_round_trip_costs
from .protective_orders import build_protective_plan


@dataclass(frozen=True)
class PaperSignal:
    symbol: str
    side: Literal["BUY", "SELL"]
    entry_price: Decimal
    stop_price: Decimal
    take_profit_price: Decimal
    quantity: Decimal
    expected_move_bps: Decimal
    spread_bps: Decimal
    slippage_bps: Decimal
    funding_bps: Decimal
    maker_fee_bps: Decimal
    taker_fee_bps: Decimal


@dataclass(frozen=True)
class PaperAdmission:
    allowed: bool
    net_edge_bps: Decimal
    risk_reward: Decimal
    reason: str


def admit_paper_signal(signal: PaperSignal, *, min_net_edge_bps: Decimal = Decimal("3"), min_rr: Decimal = Decimal("1.5")) -> PaperAdmission:
    plan = build_protective_plan(
        entry_side=signal.side,
        quantity=signal.quantity,
        entry_price=signal.entry_price,
        stop_price=signal.stop_price,
        take_profit_price=signal.take_profit_price,
        min_rr=min_rr,
    )
    costs = estimate_round_trip_costs(
        assumptions=CostAssumptions(
            entry_fee_bps=signal.taker_fee_bps,
            exit_fee_bps=signal.taker_fee_bps,
            spread_bps=signal.spread_bps,
            entry_slippage_bps=signal.slippage_bps,
            exit_slippage_bps=signal.slippage_bps,
            funding_bps=signal.funding_bps,
        ),
        expected_gross_edge_bps=signal.expected_move_bps,
    )
    if costs.net_edge_bps < min_net_edge_bps:
        return PaperAdmission(False, costs.net_edge_bps, plan.risk_reward, "net edge below execution threshold")
    return PaperAdmission(True, costs.net_edge_bps, plan.risk_reward, "cost-adjusted edge and trade geometry clear paper gate")
