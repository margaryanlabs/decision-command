from decimal import Decimal

from veto_intelligence.cross_venue_shock_fragmentation import VenueShockSnapshot, assess_shock_fragmentation


def snap(exchange, mid, *, index="100", age=200, depth="0.9"):
    return VenueShockSnapshot(exchange, Decimal(mid), Decimal(index), age, Decimal("3"), Decimal(depth))


def test_clear_when_venues_aligned():
    a = assess_shock_fragmentation([snap("BINANCE", "100"), snap("OKX", "100.05"), snap("BYBIT", "99.98")])
    assert a.state == "CLEAR"
    assert all(v.state == "ELIGIBLE" for v in a.venues)


def test_detached_venue_is_excluded_not_used_as_consensus_route():
    a = assess_shock_fragmentation([snap("BINANCE", "100"), snap("OKX", "100.02"), snap("BYBIT", "101")])
    bybit = next(v for v in a.venues if v.exchange == "BYBIT")
    assert bybit.state == "EXCLUDE"
    assert a.state in {"WATCH", "FRAGMENTED"}


def test_stale_book_is_excluded():
    a = assess_shock_fragmentation([snap("BINANCE", "100"), snap("OKX", "100.01"), snap("BYBIT", "100.02", age=5000)])
    bybit = next(v for v in a.venues if v.exchange == "BYBIT")
    assert bybit.state == "EXCLUDE"


def test_fail_closed_with_only_one_surviving_venue():
    a = assess_shock_fragmentation([
        snap("BINANCE", "100"),
        snap("OKX", "104", age=5000),
        snap("BYBIT", "96", depth="0.1"),
    ])
    assert a.state == "FRAGMENTED"
