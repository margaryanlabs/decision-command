from decimal import Decimal

import pytest

from veto_intelligence.account_reconciliation import LocalOrderState, PositionState, VenueOrderState, reconcile
from veto_intelligence.execution import InstrumentRules
from veto_intelligence.execution_accounting import CostBudget, Fill, compute_round_trip
from veto_intelligence.instrument_registry import InstrumentSnapshot, validate_and_quantize
from veto_intelligence.protective_orders import build_protective_plan, requires_emergency_exit


def test_instrument_rules_quantize_and_minimums():
    snapshot=InstrumentSnapshot(
        exchange="binance",symbol="BTCUSDT",
        rules=InstrumentRules("BTCUSDT",Decimal("0.1"),Decimal("0.001"),Decimal("0.001"),Decimal("5")),
        contract_value=Decimal("1"),max_leverage=Decimal("50"),status="TRADING",observed_at_ms=1,raw={}
    )
    qty,price=validate_and_quantize(snapshot,quantity=Decimal("0.01298"),price=Decimal("65000.09"),reference_price=Decimal("65000"))
    assert qty==Decimal("0.012")
    assert price==Decimal("65000.0")


def test_cost_budget_blocks_nominal_edge_that_dies_after_costs():
    budget=CostBudget(Decimal("8"),Decimal("1.5"),Decimal("2.5"),Decimal("2"),Decimal("1"),Decimal("1"))
    assert budget.net_edge_bps==Decimal("0")
    with pytest.raises(PermissionError): budget.assert_tradeable(Decimal("2"))


def test_round_trip_uses_net_not_gross_pnl():
    fills=[Fill("BUY",Decimal("100"),Decimal("2"),fee=Decimal("0.10")),Fill("SELL",Decimal("102"),Decimal("2"),fee=Decimal("0.10"))]
    result=compute_round_trip(fills,opening_side="BUY",decision_reference_price=Decimal("99.5"))
    assert result.gross_pnl==Decimal("4")
    assert result.net_pnl==Decimal("3.80")
    assert result.slippage_bps is not None and result.slippage_bps>0


def test_reconciliation_blocks_ghost_position():
    result=reconcile([],[],[],[PositionState("ETHUSDT","LONG",Decimal("1"))])
    assert not result.healthy
    assert "venue position exists" in result.position_mismatches[0]


def test_protective_plan_rejects_bad_rr_and_near_liquidation():
    with pytest.raises(PermissionError):
        build_protective_plan(entry_side="BUY",quantity=Decimal("1"),entry_price=Decimal("100"),stop_price=Decimal("99"),take_profit_price=Decimal("101"))
    with pytest.raises(PermissionError):
        build_protective_plan(entry_side="BUY",quantity=Decimal("1"),entry_price=Decimal("100"),stop_price=Decimal("98"),take_profit_price=Decimal("104"),liquidation_price=Decimal("99.5"))
    assert requires_emergency_exit(side="BUY",mark_price=Decimal("100"),liquidation_price=Decimal("99.5"))
