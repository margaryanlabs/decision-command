from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal

Side = Literal["BUY", "SELL"]
LiquidityRole = Literal["MAKER", "TAKER", "UNKNOWN"]


@dataclass(frozen=True)
class Fill:
    side: Side
    price: Decimal
    qty: Decimal
    fee: Decimal = Decimal("0")
    funding: Decimal = Decimal("0")
    liquidity_role: LiquidityRole = "UNKNOWN"


@dataclass(frozen=True)
class ExecutionEconomics:
    gross_pnl: Decimal
    fees: Decimal
    funding: Decimal
    net_pnl: Decimal
    entry_vwap: Decimal | None
    exit_vwap: Decimal | None
    slippage_bps: Decimal | None
    turnover: Decimal


def _vwap(rows: list[Fill]) -> Decimal | None:
    qty = sum((r.qty for r in rows), Decimal("0"))
    if qty <= 0: return None
    return sum((r.price * r.qty for r in rows), Decimal("0")) / qty


def compute_round_trip(
    fills: Iterable[Fill],
    *,
    opening_side: Side,
    decision_reference_price: Decimal | None = None,
) -> ExecutionEconomics:
    rows=list(fills)
    entries=[r for r in rows if r.side == opening_side]
    exits=[r for r in rows if r.side != opening_side]
    entry_vwap=_vwap(entries); exit_vwap=_vwap(exits)
    closed_qty=min(sum((r.qty for r in entries),Decimal("0")),sum((r.qty for r in exits),Decimal("0")))
    gross=Decimal("0")
    if closed_qty > 0 and entry_vwap is not None and exit_vwap is not None:
        delta=exit_vwap-entry_vwap
        gross=delta*closed_qty if opening_side=="BUY" else -delta*closed_qty
    fees=sum((abs(r.fee) for r in rows),Decimal("0"))
    funding=sum((r.funding for r in rows),Decimal("0"))
    net=gross-fees+funding
    turnover=sum((r.price*r.qty for r in rows),Decimal("0"))
    slippage=None
    if decision_reference_price and decision_reference_price>0 and entry_vwap is not None:
        adverse=(entry_vwap-decision_reference_price) if opening_side=="BUY" else (decision_reference_price-entry_vwap)
        slippage=(adverse/decision_reference_price)*Decimal("10000")
    return ExecutionEconomics(gross,fees,funding,net,entry_vwap,exit_vwap,slippage,turnover)


@dataclass(frozen=True)
class CostBudget:
    expected_edge_bps: Decimal
    expected_spread_bps: Decimal
    expected_slippage_bps: Decimal
    expected_fee_bps: Decimal
    expected_funding_bps: Decimal
    safety_buffer_bps: Decimal = Decimal("1")

    @property
    def total_cost_bps(self)->Decimal:
        return self.expected_spread_bps+self.expected_slippage_bps+self.expected_fee_bps+self.expected_funding_bps+self.safety_buffer_bps

    @property
    def net_edge_bps(self)->Decimal:
        return self.expected_edge_bps-self.total_cost_bps

    def assert_tradeable(self, minimum_net_edge_bps: Decimal) -> None:
        if self.net_edge_bps < minimum_net_edge_bps:
            raise PermissionError(
                f"cost-adjusted edge {self.net_edge_bps} bps below required {minimum_net_edge_bps} bps"
            )
