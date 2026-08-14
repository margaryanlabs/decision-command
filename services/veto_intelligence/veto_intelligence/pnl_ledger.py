from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

Side = Literal["BUY","SELL"]

@dataclass(frozen=True)
class LedgerFill:
    side: Side
    qty: Decimal
    price: Decimal
    fee_usd: Decimal = Decimal("0")
    funding_usd: Decimal = Decimal("0")

@dataclass(frozen=True)
class PositionLedger:
    qty: Decimal = Decimal("0")
    avg_price: Decimal = Decimal("0")
    realized_gross_usd: Decimal = Decimal("0")
    fees_usd: Decimal = Decimal("0")
    funding_usd: Decimal = Decimal("0")

    @property
    def realized_net_usd(self) -> Decimal:
        return self.realized_gross_usd - self.fees_usd - self.funding_usd


def apply_fill(state: PositionLedger, fill: LedgerFill) -> PositionLedger:
    signed = fill.qty if fill.side == "BUY" else -fill.qty
    old_qty=state.qty; new_qty=old_qty+signed
    realized=state.realized_gross_usd
    avg=state.avg_price
    if old_qty == 0 or (old_qty > 0 and signed > 0) or (old_qty < 0 and signed < 0):
        total_abs=abs(old_qty)+abs(signed)
        avg=((abs(old_qty)*avg)+(abs(signed)*fill.price))/total_abs if total_abs else Decimal("0")
    else:
        closing=min(abs(old_qty),abs(signed))
        pnl_per_unit=(fill.price-avg) if old_qty>0 else (avg-fill.price)
        realized += closing*pnl_per_unit
        if new_qty == 0:
            avg=Decimal("0")
        elif (old_qty>0 and new_qty<0) or (old_qty<0 and new_qty>0):
            avg=fill.price
    return PositionLedger(
        qty=new_qty,
        avg_price=avg,
        realized_gross_usd=realized,
        fees_usd=state.fees_usd+fill.fee_usd,
        funding_usd=state.funding_usd+fill.funding_usd,
    )


def unrealized_pnl_usd(state: PositionLedger, mark_price: Decimal) -> Decimal:
    if state.qty == 0: return Decimal("0")
    return (mark_price-state.avg_price)*state.qty
