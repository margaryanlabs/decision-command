from decimal import Decimal
from veto_intelligence.cross_asset_adaptive_venue_rerouter import VenueLiveFeedback, reroute_remaining_notional


def fb(venue, cap, exp, real=None, health="0.95", conf="0.9", snap=None, prov=None):
    return VenueLiveFeedback(venue, Decimal(cap), Decimal(exp), None if real is None else Decimal(real), Decimal(health), Decimal(conf), snap or f"s-{venue}", prov or f"p-{venue}")


def test_live_cost_deterioration_moves_flow_to_other_venue():
    r = reroute_remaining_notional(remaining_notional_usd=Decimal("100000"), feedback=[fb("Binance","100000","2","4"), fb("Bybit","100000","2.8","2.9")])
    assert r.action == "REALLOCATE"
    assert r.allocations[0].venue == "Bybit"


def test_bad_health_excludes_venue_even_if_cheap():
    r = reroute_remaining_notional(remaining_notional_usd=Decimal("50000"), feedback=[fb("Binance","50000","1","1",health="0.4"), fb("OKX","50000","3","3")])
    assert r.allocations[0].venue == "OKX"
    assert "Binance" in r.excluded_venues


def test_split_respects_concentration_cap():
    r = reroute_remaining_notional(remaining_notional_usd=Decimal("100000"), feedback=[fb("Binance","100000","2","2"), fb("Bybit","100000","2.5","2.5")])
    assert len(r.allocations) == 2
    assert r.allocations[0].notional_usd <= Decimal("65000")


def test_no_safe_capacity_holds_residual():
    r = reroute_remaining_notional(remaining_notional_usd=Decimal("10000"), feedback=[fb("Binance","0","2","2")])
    assert r.action == "HOLD"
    assert r.residual_usd == Decimal("10000")


def test_duplicate_snapshot_blocks():
    r = reroute_remaining_notional(remaining_notional_usd=Decimal("10000"), feedback=[fb("Binance","10000","2","2",snap="same"), fb("Bybit","10000","2","2",snap="same")])
    assert r.action == "BLOCK"


def test_low_confidence_excludes_venue():
    r = reroute_remaining_notional(remaining_notional_usd=Decimal("10000"), feedback=[fb("Binance","10000","1","1",conf="0.2"), fb("Bybit","10000","3","3")])
    assert r.allocations[0].venue == "Bybit"
