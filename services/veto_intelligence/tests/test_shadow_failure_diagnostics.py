from decimal import Decimal

from veto_intelligence.failure_attribution import FailureEvidence, attribute_failure
from veto_intelligence.monte_carlo_stress import run_monte_carlo_stress


def test_execution_failure_is_attributed_when_slippage_blows_out():
    out = attribute_failure(FailureEvidence(
        expected_net_edge_bps=Decimal("12"),
        realized_net_return_bps=Decimal("-8"),
        mfe_bps=Decimal("20"),
        mae_bps=Decimal("-12"),
        realized_slippage_bps=Decimal("14"),
        expected_slippage_bps=Decimal("2"),
        realized_cost_bps=Decimal("5"),
        expected_cost_bps=Decimal("4"),
        regime_confidence=Decimal("0.82"),
        regime_changed_during_trade=False,
    ))
    assert out.primary_cause == "EXECUTION"


def test_regime_failure_when_market_changes_mid_trade():
    out = attribute_failure(FailureEvidence(
        expected_net_edge_bps=Decimal("10"),
        realized_net_return_bps=Decimal("-15"),
        mfe_bps=Decimal("9"),
        mae_bps=Decimal("-25"),
        realized_slippage_bps=Decimal("2"),
        expected_slippage_bps=Decimal("2"),
        realized_cost_bps=Decimal("4"),
        expected_cost_bps=Decimal("4"),
        regime_confidence=Decimal("0.70"),
        regime_changed_during_trade=True,
    ))
    assert out.primary_cause in {"REGIME", "SIGNAL"}
    assert out.secondary_cause in {"REGIME", "SIGNAL", None}


def test_monte_carlo_rejects_small_sample():
    out = run_monte_carlo_stress([Decimal("2")] * 50)
    assert out.stress_pass is False
    assert "INSUFFICIENT_SAMPLE" in out.reason


def test_monte_carlo_can_pass_stable_positive_shadow_edge():
    sample = [Decimal("8"), Decimal("6"), Decimal("7"), Decimal("5"), Decimal("9")] * 40
    out = run_monte_carlo_stress(sample, simulations=500, horizon_trades=50, drawdown_limit_bps=Decimal("300"))
    assert out.stress_pass is True
    assert out.p05_terminal_return_bps > 0
