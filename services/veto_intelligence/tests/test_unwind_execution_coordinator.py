from __future__ import annotations

from decimal import Decimal

import pytest

from veto_intelligence.controlled_unwind import UnwindInstruction, UnwindPlan
from veto_intelligence.execution import OrderReceipt
from veto_intelligence.unwind_execution_coordinator import (
    LivePositionTruth,
    PortfolioSafetyState,
    UnwindExecutionCoordinator,
)


class FakeAdapter:
    name = "binance"
    def __init__(self): self.intents=[]
    async def place_order(self,intent):
        self.intents.append(intent)
        return OrderReceipt("binance", intent.symbol, intent.client_order_id, "1", "FILLED", 1, {})


@pytest.mark.asyncio
async def test_stops_after_first_verified_step_when_portfolio_safe():
    adapter=FakeAdapter(); safety_calls=0
    async def position(exchange,symbol): return LivePositionTruth(exchange,symbol,"LONG",Decimal("1"),Decimal("10000"))
    async def safety():
        nonlocal safety_calls; safety_calls += 1
        return PortfolioSafetyState(safe=safety_calls >= 4,effective_leverage=Decimal("1.1"),margin_utilization=Decimal("0.4"),min_liquidation_distance_fraction=Decimal("0.2"))
    async def reconcile(exchange,symbol,client_order_id): return True
    plan=UnwindPlan(Decimal("8000"),Decimal("8000"),Decimal("12000"),Decimal("1.2"),True,(
        UnwindInstruction("binance","BTCUSDT","REDUCE",Decimal("5000"),Decimal("0.5"),Decimal("10"),"risk"),
        UnwindInstruction("binance","ETHUSDT","REDUCE",Decimal("3000"),Decimal("0.5"),Decimal("5"),"risk"),
    ))
    result=await UnwindExecutionCoordinator(adapters={"binance":adapter},resolve_position=position,resolve_safety=safety,reconcile_step=reconcile).execute(plan)
    assert result.status == "SAFE"
    assert len(adapter.intents) == 1
    assert adapter.intents[0].reduce_only is True
    assert adapter.intents[0].side == "SELL"


@pytest.mark.asyncio
async def test_short_position_uses_buy_reduce_only():
    adapter=FakeAdapter()
    async def position(exchange,symbol): return LivePositionTruth(exchange,symbol,"SHORT",Decimal("2"),Decimal("1000"))
    states=iter([
        PortfolioSafetyState(False,Decimal("2"),Decimal("0.8"),Decimal("0.04")),
        PortfolioSafetyState(False,Decimal("2"),Decimal("0.8"),Decimal("0.04")),
        PortfolioSafetyState(True,Decimal("1"),Decimal("0.4"),Decimal("0.2")),
    ])
    async def safety(): return next(states)
    async def reconcile(*args): return True
    plan=UnwindPlan(Decimal("1000"),Decimal("1000"),Decimal("1000"),Decimal("1"),True,(
        UnwindInstruction("binance","BTCUSDT","REDUCE",Decimal("1000"),Decimal("0.5"),Decimal("1"),"risk"),
    ))
    result=await UnwindExecutionCoordinator(adapters={"binance":adapter},resolve_position=position,resolve_safety=safety,reconcile_step=reconcile).execute(plan)
    assert result.status == "SAFE"
    assert adapter.intents[0].side == "BUY"
    assert adapter.intents[0].reduce_only is True


@pytest.mark.asyncio
async def test_reconciliation_failure_fails_closed_and_stops():
    adapter=FakeAdapter()
    async def position(exchange,symbol): return LivePositionTruth(exchange,symbol,"LONG",Decimal("1"),Decimal("10000"))
    async def safety(): return PortfolioSafetyState(False,Decimal("2"),Decimal("0.8"),Decimal("0.03"))
    async def reconcile(*args): return False
    plan=UnwindPlan(Decimal("5000"),Decimal("5000"),Decimal("5000"),Decimal("1"),True,(
        UnwindInstruction("binance","BTCUSDT","REDUCE",Decimal("5000"),Decimal("0.5"),Decimal("1"),"risk"),
    ))
    result=await UnwindExecutionCoordinator(adapters={"binance":adapter},resolve_position=position,resolve_safety=safety,reconcile_step=reconcile).execute(plan)
    assert result.status == "FAILED"
    assert len(result.completed_steps) == 0
    assert len(adapter.intents) == 1
