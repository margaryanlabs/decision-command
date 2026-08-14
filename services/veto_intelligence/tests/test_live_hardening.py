from decimal import Decimal

from veto_intelligence.kill_switch import should_trip_kill_switch
from veto_intelligence.pnl_ledger import LedgerFill, PositionLedger, apply_fill, unrealized_pnl_usd


def test_kill_switch_trips_on_unprotected_position():
    active,reason=should_trip_kill_switch(private_stream_stale=False,reconciliation_mismatch=False,unprotected_position=True,venue_critical=False,daily_loss_breached=False,proof_revoked=False,unknown_order_count=0)
    assert active and "protective stop" in (reason or "")


def test_kill_switch_trips_on_unknown_order():
    active,reason=should_trip_kill_switch(private_stream_stale=False,reconciliation_mismatch=False,unprotected_position=False,venue_critical=False,daily_loss_breached=False,proof_revoked=False,unknown_order_count=1)
    assert active and "UNKNOWN" in (reason or "")


def test_realized_pnl_net_of_fees():
    state=PositionLedger()
    state=apply_fill(state,LedgerFill("BUY",Decimal("1"),Decimal("100"),fee_usd=Decimal("0.05")))
    state=apply_fill(state,LedgerFill("SELL",Decimal("1"),Decimal("110"),fee_usd=Decimal("0.05")))
    assert state.qty == 0
    assert state.realized_gross_usd == Decimal("10")
    assert state.realized_net_usd == Decimal("9.90")


def test_flip_position_resets_average_to_flip_fill():
    state=apply_fill(PositionLedger(),LedgerFill("BUY",Decimal("1"),Decimal("100")))
    state=apply_fill(state,LedgerFill("SELL",Decimal("2"),Decimal("105")))
    assert state.qty == Decimal("-1")
    assert state.avg_price == Decimal("105")
    assert state.realized_gross_usd == Decimal("5")
    assert unrealized_pnl_usd(state,Decimal("100")) == Decimal("5")
