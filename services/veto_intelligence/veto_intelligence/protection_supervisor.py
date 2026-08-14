from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable, Literal

from .protective_orders import ProtectivePlan

ProtectionState=Literal['PENDING','PROTECTED','UNPROTECTED','FLATTENING','FLAT']


@dataclass(frozen=True)
class ProtectionSnapshot:
    state: ProtectionState
    stop_present: bool
    stop_qty: Decimal
    position_qty: Decimal
    stop_price: Decimal | None
    reason: str | None = None


class ProtectionSupervisor:
    """Fail-closed protection invariant for leveraged positions.

    A non-zero live position must have confirmed exchange-side stop coverage. If the invariant is
    broken the caller is instructed to flatten; no new risk may be admitted until protection truth
    is restored and reconciliation is clean.
    """

    def __init__(self, *, flatten: Callable[[str, Decimal], Awaitable[None]]):
        self.flatten=flatten

    async def verify_or_flatten(
        self,
        *,
        symbol:str,
        position_qty:Decimal,
        confirmed_stop_qty:Decimal,
        confirmed_stop_price:Decimal | None,
        plan:ProtectivePlan,
        environment:str,
    )->ProtectionSnapshot:
        if position_qty == 0:
            return ProtectionSnapshot('FLAT',True,Decimal('0'),Decimal('0'),confirmed_stop_price)
        stop_present=confirmed_stop_price is not None and confirmed_stop_qty >= abs(position_qty)
        if stop_present:
            return ProtectionSnapshot('PROTECTED',True,confirmed_stop_qty,position_qty,confirmed_stop_price)
        reason=f'unprotected {symbol}: position {position_qty} but confirmed stop coverage {confirmed_stop_qty}'
        if environment == 'LIVE':
            await self.flatten(symbol,abs(position_qty))
            return ProtectionSnapshot('FLATTENING',False,confirmed_stop_qty,position_qty,confirmed_stop_price,reason)
        return ProtectionSnapshot('UNPROTECTED',False,confirmed_stop_qty,position_qty,confirmed_stop_price,reason)
