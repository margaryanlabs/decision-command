from decimal import Decimal

from veto_intelligence.censoring_aware_evaluation import CensoringAssessment
from veto_intelligence.experiment_balance_auditor import BalanceAssessment
from veto_intelligence.experiment_governance import govern_experiment
from veto_intelligence.sequential_experiment_controller import ExperimentDecision


def test_balanced_promotion_is_allowed_in_shadow():
    sequential = ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence")
    balance = BalanceAssessment("BALANCED", 100, 100, Decimal("0.05"), tuple(), "balanced")
    censoring = CensoringAssessment("PASS", Decimal("3"), Decimal("2"), Decimal("0.02"), 200, "robust")
    result = govern_experiment(sequential, balance, censoring=censoring)
    assert result.action == "PROMOTE_SHADOW"


def test_rebalance_blocks_promotion():
    sequential = ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence")
    balance = BalanceAssessment("REBALANCE", 120, 60, Decimal("0.33"), (("BTCUSDT", "TREND", "HIGH", "DEEP", "US"),), "imbalanced")
    result = govern_experiment(sequential, balance)
    assert result.action == "REBALANCE"
    assert result.challenger_allocation <= Decimal("0.10")


def test_hard_imbalance_pauses_challenger():
    sequential = ExperimentDecision("CONTINUE", "c1", Decimal("0.05"), Decimal("0.95"), "continue")
    balance = BalanceAssessment("PAUSE", 150, 20, Decimal("0.60"), (("ETHUSDT", "RANGE", "LOW", "THIN", "ASIA"),), "hard imbalance")
    result = govern_experiment(sequential, balance)
    assert result.action == "PAUSE"
    assert result.challenger_allocation == Decimal("0")


def test_strong_rejection_does_not_wait_for_balance():
    sequential = ExperimentDecision("STOP_REJECT", "c1", Decimal("0"), Decimal("1"), "bad challenger")
    balance = BalanceAssessment("REBALANCE", 120, 60, Decimal("0.33"), tuple(), "imbalanced")
    result = govern_experiment(sequential, balance)
    assert result.action == "STOP_REJECT"


def test_censoring_block_prevents_promotion():
    sequential = ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence")
    balance = BalanceAssessment("BALANCED", 100, 100, Decimal("0.02"), tuple(), "balanced")
    censoring = CensoringAssessment("BLOCK", Decimal("5"), Decimal("-1"), Decimal("0.15"), 200, "edge disappears")
    result = govern_experiment(sequential, balance, censoring=censoring)
    assert result.action == "PAUSE"
    assert result.challenger_allocation == Decimal("0")


def test_censoring_watch_keeps_bounded_shadow_only():
    sequential = ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence")
    balance = BalanceAssessment("BALANCED", 100, 100, Decimal("0.02"), tuple(), "balanced")
    censoring = CensoringAssessment("WATCH", Decimal("4"), Decimal("0.1"), Decimal("0.08"), 200, "thin margin")
    result = govern_experiment(sequential, balance, censoring=censoring)
    assert result.action == "CONTINUE"
    assert result.challenger_allocation <= Decimal("0.05")
