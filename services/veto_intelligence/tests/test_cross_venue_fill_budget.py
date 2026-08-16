from decimal import Decimal
from veto_intelligence.cross_venue_fill_budget import FillReservation, assess_cross_venue_fill_budget


def r(i, venue, reserved, filled="0", state="OPEN", prov=None):
    return FillReservation(i, venue, Decimal(reserved), Decimal(filled), state, prov or f"p-{i}")


def test_atomic_budget_allows_only_remaining_notional():
    d = assess_cross_venue_fill_budget(target_notional=Decimal("100"), executed_notional=Decimal("40"), requested_slice_notional=Decimal("50"), reservations=[r("a","binance","30")], reconciliation_clean=True)
    assert d.action == "ALLOW"
    assert d.allowed_slice_notional == Decimal("30")


def test_full_reservation_holds_new_slice():
    d = assess_cross_venue_fill_budget(target_notional=Decimal("100"), executed_notional=Decimal("50"), requested_slice_notional=Decimal("10"), reservations=[r("a","bybit","50")], reconciliation_clean=True)
    assert d.action == "HOLD"
    assert d.allowed_slice_notional == 0


def test_unknown_reservation_requires_reconciliation():
    d = assess_cross_venue_fill_budget(target_notional=Decimal("100"), executed_notional=Decimal("20"), requested_slice_notional=Decimal("10"), reservations=[r("a","okx","20", state="UNKNOWN")], reconciliation_clean=True)
    assert d.action == "HOLD"


def test_dirty_reconciliation_holds():
    d = assess_cross_venue_fill_budget(target_notional=Decimal("100"), executed_notional=Decimal("20"), requested_slice_notional=Decimal("10"), reservations=[], reconciliation_clean=False)
    assert d.action == "HOLD"


def test_budget_overrun_blocks():
    d = assess_cross_venue_fill_budget(target_notional=Decimal("100"), executed_notional=Decimal("90"), requested_slice_notional=Decimal("5"), reservations=[r("a","binance","20")], reconciliation_clean=True)
    assert d.action == "BLOCK"


def test_duplicate_provenance_blocks():
    xs = [r("a","binance","10",prov="same"), r("b","bybit","10",prov="same")]
    d = assess_cross_venue_fill_budget(target_notional=Decimal("100"), executed_notional=Decimal("20"), requested_slice_notional=Decimal("10"), reservations=xs, reconciliation_clean=True)
    assert d.action == "BLOCK"


def test_partial_fill_only_reserves_remaining_amount():
    d = assess_cross_venue_fill_budget(target_notional=Decimal("100"), executed_notional=Decimal("40"), requested_slice_notional=Decimal("50"), reservations=[r("a","binance","30",filled="20")], reconciliation_clean=True)
    assert d.reserved_notional == Decimal("10")
    assert d.allowed_slice_notional == Decimal("50")
