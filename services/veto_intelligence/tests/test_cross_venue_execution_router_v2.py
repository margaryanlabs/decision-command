from decimal import Decimal
from veto_intelligence.cross_venue_execution_router_v2 import VenueQuote, route_cross_venue_execution


def q(name, spread="1", fee="2", slip="1", impact="1", latency="20", health="0.95", conf="0.9", cap="100000", prov=None):
    return VenueQuote(name, Decimal(spread), Decimal(fee), Decimal(slip), Decimal(impact), Decimal(latency), Decimal(health), Decimal(conf), Decimal(cap), prov or f"p-{name}")


def test_best_total_cost_wins_not_best_spread_only():
    r = route_cross_venue_execution(requested_notional_usd=Decimal("10000"), venues=[
        q("Binance", spread="0.5", slip="4", impact="3"),
        q("Bybit", spread="1.0", slip="1", impact="1"),
    ], max_venue_fraction=Decimal("1"))
    assert r.state == "ROUTE"
    assert r.allocations[0].venue == "Bybit"


def test_low_health_or_confidence_is_excluded():
    r = route_cross_venue_execution(requested_notional_usd=Decimal("10000"), venues=[
        q("Binance", spread="0.1", health="0.5"),
        q("OKX", spread="1.0", health="0.95"),
    ], max_venue_fraction=Decimal("1"))
    assert r.allocations[0].venue == "OKX"


def test_split_respects_per_venue_fraction():
    r = route_cross_venue_execution(requested_notional_usd=Decimal("100000"), venues=[q("Binance"), q("Bybit", spread="1.1")], max_venue_fraction=Decimal("0.60"))
    assert r.state == "SPLIT"
    assert sum(a.notional_usd for a in r.allocations) == Decimal("100000")
    assert max(a.notional_usd for a in r.allocations) <= Decimal("60000")


def test_residual_is_held_when_safe_capacity_is_insufficient():
    r = route_cross_venue_execution(requested_notional_usd=Decimal("100000"), venues=[q("Binance", cap="20000"), q("Bybit", cap="30000")], max_venue_fraction=Decimal("0.65"))
    assert r.planned_notional_usd == Decimal("50000")
    assert r.unallocated_notional_usd == Decimal("50000")


def test_duplicate_provenance_blocks():
    r = route_cross_venue_execution(requested_notional_usd=Decimal("10000"), venues=[q("Binance", prov="same"), q("Bybit", prov="same")])
    assert r.state == "BLOCK"


def test_no_healthy_venues_holds():
    r = route_cross_venue_execution(requested_notional_usd=Decimal("10000"), venues=[q("Binance", health="0.2"), q("Bybit", conf="0.2")])
    assert r.state == "HOLD"
