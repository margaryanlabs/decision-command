from decimal import Decimal

from veto_intelligence.cross_venue_execution_saga_recovery import (
    DurableReservation,
    VenueReconciliation,
    recover_execution_saga,
)


def d(rid, venue, reserved, filled, prov):
    return DurableReservation(rid, venue, Decimal(reserved), Decimal(filled), prov)


def v(rid, venue, truth, filled, remaining, prov):
    return VenueReconciliation(rid, venue, truth, Decimal(filled), Decimal(remaining), prov)


def test_clean_restart_resumes_with_remaining_budget():
    r = recover_execution_saga(
        target_notional=Decimal("100"),
        durable_reservations=[d("a", "binance", "60", "20", "d1"), d("b", "bybit", "40", "10", "d2")],
        reconciliations=[v("a", "binance", "OPEN", "20", "40", "r1"), v("b", "bybit", "CANCELLED", "10", "0", "r2")],
        account_position_notional=Decimal("30"),
    )
    assert r.state == "RESUME"
    assert r.reconciled_executed_notional == Decimal("30")
    assert r.active_reserved_notional == Decimal("40")
    assert r.available_notional == Decimal("30")


def test_missing_reconciliation_holds_and_keeps_budget_reserved():
    r = recover_execution_saga(
        target_notional=Decimal("100"),
        durable_reservations=[d("a", "binance", "50", "10", "d1")],
        reconciliations=[],
        account_position_notional=Decimal("10"),
    )
    assert r.state == "HOLD"
    assert r.active_reserved_notional == Decimal("40")
    assert r.available_notional == 0


def test_account_truth_can_reveal_missed_fill_and_reduce_available_budget():
    r = recover_execution_saga(
        target_notional=Decimal("100"),
        durable_reservations=[d("a", "binance", "50", "10", "d1")],
        reconciliations=[v("a", "binance", "CANCELLED", "10", "0", "r1")],
        account_position_notional=Decimal("35"),
    )
    assert r.state == "RESUME"
    assert r.reconciled_executed_notional == Decimal("35")
    assert r.available_notional == Decimal("65")


def test_material_overfill_triggers_emergency_derisk():
    r = recover_execution_saga(
        target_notional=Decimal("100"),
        durable_reservations=[d("a", "binance", "100", "100", "d1")],
        reconciliations=[v("a", "binance", "FILLED", "100", "0", "r1")],
        account_position_notional=Decimal("105"),
    )
    assert r.state == "EMERGENCY_DERISK"
    assert r.overfill_notional == Decimal("5")


def test_unknown_truth_holds():
    r = recover_execution_saga(
        target_notional=Decimal("100"),
        durable_reservations=[d("a", "okx", "30", "5", "d1")],
        reconciliations=[v("a", "okx", "UNKNOWN", "5", "0", "r1")],
        account_position_notional=Decimal("5"),
    )
    assert r.state == "HOLD"
    assert "a" in r.unresolved_reservations


def test_reused_provenance_blocks_recovery():
    r = recover_execution_saga(
        target_notional=Decimal("100"),
        durable_reservations=[d("a", "binance", "30", "0", "same")],
        reconciliations=[v("a", "binance", "OPEN", "0", "30", "same")],
        account_position_notional=Decimal("0"),
    )
    assert r.state == "BLOCKED"
