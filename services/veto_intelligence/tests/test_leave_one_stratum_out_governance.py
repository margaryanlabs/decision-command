from decimal import Decimal

from veto_intelligence.experiment_balance_auditor import BalanceAssessment
from veto_intelligence.experiment_governance import govern_experiment
from veto_intelligence.leave_one_stratum_out import LeaveOneOutAssessment
from veto_intelligence.sequential_experiment_controller import ExperimentDecision


def test_robustness_block_pauses_promotion():
    sequential = ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence")
    balance = BalanceAssessment("BALANCED", 100, 100, Decimal("0.05"), tuple(), "balanced")
    robustness = LeaveOneOutAssessment(
        "BLOCK", 150, 4, Decimal("2.0"), Decimal("-0.3"),
        ("BTCUSDT", "TREND", "HIGH", "DEEP", "US"),
        (("BTCUSDT", "TREND", "HIGH", "DEEP", "US"),),
        "fragile",
    )
    result = govern_experiment(sequential, balance, robustness=robustness)
    assert result.action == "PAUSE"
    assert result.challenger_allocation == Decimal("0")


def test_robustness_watch_keeps_bounded_shadow_only():
    sequential = ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence")
    balance = BalanceAssessment("BALANCED", 100, 100, Decimal("0.05"), tuple(), "balanced")
    robustness = LeaveOneOutAssessment("WATCH", 150, 4, Decimal("1.0"), Decimal("0.1"), None, tuple(), "thin buffer")
    result = govern_experiment(sequential, balance, robustness=robustness)
    assert result.action == "CONTINUE"
    assert result.challenger_allocation <= Decimal("0.05")
