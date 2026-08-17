from decimal import Decimal
from veto_intelligence.cross_venue_compensating_actions import VenueOrderState, VenueExposure, build_compensating_plan


def test_overfill_cancels_open_risk_and_reduces_exact_excess():
    orders = [VenueOrderState("r1", "Bybit", Decimal("20"), "OPEN", "p-r1")]
    exposures = [
        VenueExposure("Binance", Decimal("80"), Decimal("0.9"), Decimal("2"), Decimal("0.95"), "p-b"),
        VenueExposure("Bybit", Decimal("30"), Decimal("0.7"), Decimal("3"), Decimal("0.9"), "p-y"),
    ]
    r = build_compensating_plan(target_notional=Decimal("100"), orders=orders, exposures=exposures)
    assert r.action == "REDUCE_ONLY"
    assert r.overfill_notional == Decimal("10")
    assert r.planned_reduce_notional == Decimal("10")
    assert any(i.action == "CANCEL" and i.reservation_id == "r1" for i in r.instructions)
    assert sum(i.notional for i in r.instructions if i.action == "REDUCE_ONLY") == Decimal("10")


def test_no_overfill_only_cancels_open_reservations():
    orders = [VenueOrderState("r1", "OKX", Decimal("15"), "OPEN", "p-r1")]
    exposures = [VenueExposure("Binance", Decimal("90"), Decimal("0.9"), Decimal("2"), Decimal("0.95"), "p-b")]
    r = build_compensating_plan(target_notional=Decimal("100"), orders=orders, exposures=exposures)
    assert r.action == "KEEP"
    assert r.planned_reduce_notional == 0
    assert any(i.action == "CANCEL" for i in r.instructions)


def test_no_healthy_venue_holds_overfill():
    exposures = [VenueExposure("Binance", Decimal("120"), Decimal("0.2"), Decimal("10"), Decimal("0.3"), "p-b")]
    r = build_compensating_plan(target_notional=Decimal("100"), orders=[], exposures=exposures)
    assert r.action == "HOLD"
    assert r.overfill_notional == Decimal("20")


def test_duplicate_provenance_blocks():
    exposures = [
        VenueExposure("Binance", Decimal("60"), Decimal("0.9"), Decimal("2"), Decimal("0.95"), "same"),
        VenueExposure("Bybit", Decimal("50"), Decimal("0.8"), Decimal("2"), Decimal("0.9"), "same"),
    ]
    r = build_compensating_plan(target_notional=Decimal("100"), orders=[], exposures=exposures)
    assert r.action == "BLOCK"


def test_compensation_never_reduces_more_than_overfill():
    exposures = [VenueExposure("Binance", Decimal("150"), Decimal("1"), Decimal("1"), Decimal("1"), "p-b")]
    r = build_compensating_plan(target_notional=Decimal("100"), orders=[], exposures=exposures)
    assert r.planned_reduce_notional == Decimal("50")
