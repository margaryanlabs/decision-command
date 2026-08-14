from decimal import Decimal

from veto_intelligence.portfolio_risk_engine import (
    PortfolioLimits,
    PositionRisk,
    assess_portfolio,
)


def test_rejects_aggregate_stop_risk_breach():
    existing = [PositionRisk("BTCUSDT", "LONG", Decimal("40000"), Decimal("900"))]
    proposed = PositionRisk("ETHUSDT", "LONG", Decimal("25000"), Decimal("500"))
    out = assess_portfolio(
        equity_usd=Decimal("50000"),
        existing=existing,
        proposed=proposed,
        correlations={("BTCUSDT", "ETHUSDT"): Decimal("0.90")},
        limits=PortfolioLimits(max_portfolio_risk_fraction=Decimal("0.02")),
    )
    assert out.action == "NO_TRADE"
    assert out.size_multiplier == 0


def test_highly_correlated_same_direction_trade_is_reduced():
    existing = [PositionRisk("BTCUSDT", "LONG", Decimal("15000"), Decimal("150"), "CRYPTO_BETA")]
    proposed = PositionRisk("ETHUSDT", "LONG", Decimal("12000"), Decimal("120"), "CRYPTO_BETA")
    out = assess_portfolio(
        equity_usd=Decimal("50000"),
        existing=existing,
        proposed=proposed,
        correlations={("BTCUSDT", "ETHUSDT"): Decimal("0.92")},
    )
    assert out.action == "REDUCE"
    assert out.size_multiplier <= Decimal("0.50")
    assert out.max_correlated_overlap == Decimal("0.92")


def test_diversified_low_risk_trade_can_pass():
    existing = [PositionRisk("BTCUSDT", "LONG", Decimal("7000"), Decimal("70"), "CRYPTO_BETA")]
    proposed = PositionRisk("XAUUSD", "LONG", Decimal("5000"), Decimal("50"), "GOLD")
    out = assess_portfolio(
        equity_usd=Decimal("50000"),
        existing=existing,
        proposed=proposed,
        correlations={("BTCUSDT", "XAUUSD"): Decimal("0.05")},
    )
    assert out.action == "ALLOW"
    assert out.size_multiplier == Decimal("1")


def test_opposite_direction_can_reduce_net_exposure():
    existing = [PositionRisk("BTCUSDT", "LONG", Decimal("18000"), Decimal("120"))]
    proposed = PositionRisk("ETHUSDT", "SHORT", Decimal("10000"), Decimal("100"))
    out = assess_portfolio(
        equity_usd=Decimal("50000"),
        existing=existing,
        proposed=proposed,
        correlations={("BTCUSDT", "ETHUSDT"): Decimal("0.90")},
    )
    assert out.net_exposure_multiple < out.gross_exposure_multiple
