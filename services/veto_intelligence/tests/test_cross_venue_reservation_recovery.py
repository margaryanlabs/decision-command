from datetime import datetime, timedelta, timezone
from decimal import Decimal

from veto_intelligence.cross_venue_reservation_recovery import ReservationRecoveryRecord, assess_reservation_recovery

NOW = datetime(2026, 8, 16, 12, 0, tzinfo=timezone.utc)


def rec(rid, state="OPEN", age=5, resolution=None, filled="0", reserved="100", prov=None):
    return ReservationRecoveryRecord(rid, "Binance", Decimal(reserved), Decimal(filled), state, NOW - timedelta(seconds=age), prov or f"p-{rid}", resolution)


def test_open_reservation_within_ttl_stays_active():
    r = assess_reservation_recovery([rec("r1")], now=NOW, ttl_seconds=30)
    assert r.state == "ACTIVE"
    assert r.active_reserved_notional == Decimal("100")


def test_expired_reservation_never_auto_releases():
    r = assess_reservation_recovery([rec("r1", age=60)], now=NOW, ttl_seconds=30)
    assert r.state == "HOLD"
    assert r.active_reserved_notional == Decimal("100")
    assert r.unresolved_reservations == ("r1",)


def test_confirmed_cancelled_releases_budget():
    r = assess_reservation_recovery([rec("r1", age=60, resolution="CONFIRMED_CANCELLED")], now=NOW)
    assert r.state == "RECOVERED"
    assert r.released_notional == Decimal("100")
    assert r.active_reserved_notional == 0


def test_confirmed_fill_consumes_remaining_budget():
    r = assess_reservation_recovery([rec("r1", age=60, resolution="CONFIRMED_FILLED", filled="40")], now=NOW)
    assert r.state == "RECOVERED"
    assert r.confirmed_filled_notional == Decimal("100")


def test_confirmed_open_keeps_budget_reserved_and_holds():
    r = assess_reservation_recovery([rec("r1", age=60, resolution="CONFIRMED_OPEN", filled="20")], now=NOW)
    assert r.state == "HOLD"
    assert r.active_reserved_notional == Decimal("80")


def test_duplicate_provenance_blocks():
    a = rec("r1", prov="same")
    b = rec("r2", prov="same")
    r = assess_reservation_recovery([a, b], now=NOW)
    assert r.state == "BLOCKED"


def test_filled_state_requires_zero_remaining():
    r = assess_reservation_recovery([rec("r1", state="FILLED", filled="90")], now=NOW)
    assert r.state == "BLOCKED"
