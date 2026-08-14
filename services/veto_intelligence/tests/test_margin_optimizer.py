from decimal import Decimal

from veto_intelligence.margin_optimizer import VenueMarginState, optimize_margin


def test_safe_margin_holds():
    out = optimize_margin([VenueMarginState("binance",Decimal("10000"),Decimal("7000"),Decimal("10000"),Decimal("8000"),Decimal("0.20"))])
    assert out.recommendations[0].action == "HOLD"


def test_high_margin_utilization_deleverages():
    out = optimize_margin([VenueMarginState("bybit",Decimal("10000"),Decimal("1500"),Decimal("10000"),Decimal("18000"),Decimal("0.08"))])
    rec = out.recommendations[0]
    assert rec.action == "DELEVERAGE"
    assert rec.deleverage_usd > 0


def test_close_liquidation_forces_minimum_deleverage():
    out = optimize_margin([VenueMarginState("okx",Decimal("10000"),Decimal("5000"),Decimal("10000"),Decimal("12000"),Decimal("0.03"))])
    rec = out.recommendations[0]
    assert rec.action == "DELEVERAGE"
    assert rec.deleverage_usd >= Decimal("3000")
