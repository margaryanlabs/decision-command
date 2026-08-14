from decimal import Decimal

from veto_intelligence.liquidity_stress import assess_liquidity_stress
from veto_intelligence.shadow_execution import BookLevel, BookSnapshot


def _book() -> BookSnapshot:
    return BookSnapshot(
        bids=(BookLevel(Decimal("99.9"),Decimal("10")),BookLevel(Decimal("99.8"),Decimal("20"))),
        asks=(BookLevel(Decimal("100.1"),Decimal("10")),BookLevel(Decimal("100.2"),Decimal("20"))),
    )


def test_healthy_depth_allows_small_position():
    out=assess_liquidity_stress(
        book=_book(),entry_side="BUY",quantity=Decimal("2"),stop_price=Decimal("98"),reference_price=Decimal("100"),expected_liquidation_price=Decimal("90")
    )
    assert out.action=="ALLOW"


def test_thin_stressed_depth_rejects_large_position():
    out=assess_liquidity_stress(
        book=_book(),entry_side="BUY",quantity=Decimal("25"),stop_price=Decimal("98"),reference_price=Decimal("100"),expected_liquidation_price=Decimal("90")
    )
    assert out.action=="NO_TRADE"
    assert out.stressed_fill_fraction < Decimal("0.90")


def test_liquidation_too_close_rejects():
    out=assess_liquidity_stress(
        book=_book(),entry_side="BUY",quantity=Decimal("2"),stop_price=Decimal("98"),reference_price=Decimal("100"),expected_liquidation_price=Decimal("97.5")
    )
    assert out.action=="NO_TRADE"
