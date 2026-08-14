from decimal import Decimal

from veto_intelligence.portfolio_circuit_breaker import evaluate_portfolio_circuit


def test_daily_loss_halts_new_risk():
    state=evaluate_portfolio_circuit(
        equity_usd=Decimal("48000"),high_watermark_equity_usd=Decimal("51000"),daily_start_equity_usd=Decimal("50000"),expected_shortfall_fraction=Decimal("0.02")
    )
    assert state.action=="HALT_NEW_RISK"


def test_emergency_drawdown_flattens():
    state=evaluate_portfolio_circuit(
        equity_usd=Decimal("43000"),high_watermark_equity_usd=Decimal("50000"),daily_start_equity_usd=Decimal("50000"),expected_shortfall_fraction=Decimal("0.02")
    )
    assert state.action=="FLATTEN"


def test_healthy_portfolio_allows():
    state=evaluate_portfolio_circuit(
        equity_usd=Decimal("49800"),high_watermark_equity_usd=Decimal("50000"),daily_start_equity_usd=Decimal("50000"),expected_shortfall_fraction=Decimal("0.015")
    )
    assert state.action=="ALLOW"
