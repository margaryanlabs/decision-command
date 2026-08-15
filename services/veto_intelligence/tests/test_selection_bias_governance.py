from decimal import Decimal

from veto_intelligence.experiment_balance_auditor import BalanceAssessment
from veto_intelligence.experiment_governance import govern_experiment
from veto_intelligence.selection_bias_auditor import SelectionBiasAssessment
from veto_intelligence.sequential_experiment_controller import ExperimentDecision


def seq(action="STOP_PROMOTE_SHADOW"):
    return ExperimentDecision(action, "c1", Decimal("0.05"), Decimal("0.95"), "test")


def bal(decision="BALANCED"):
    return BalanceAssessment(decision, 100, 100, Decimal("0.05"), tuple(), "test")


def bias(decision="CLEAR"):
    return SelectionBiasAssessment(decision, 100, 100, Decimal("0.02"), Decimal("0.03"), Decimal("0.01"), Decimal("0.02"), tuple(), "test")


def test_clear_missingness_allows_balanced_promotion():
    result = govern_experiment(seq(), bal(), bias("CLEAR"))
    assert result.action == "PROMOTE_SHADOW"


def test_blocked_missingness_prevents_promotion():
    bad = SelectionBiasAssessment("BLOCK_PROMOTION", 100, 100, Decimal("0.02"), Decimal("0.25"), Decimal("0.23"), Decimal("0.25"), ("TIMEOUT",), "bad")
    result = govern_experiment(seq(), bal(), bad)
    assert result.action == "PAUSE"
    assert result.challenger_allocation == 0


def test_watch_missingness_caps_exploration():
    result = govern_experiment(ExperimentDecision("CONTINUE", "c1", Decimal("0.10"), Decimal("0.90"), "test"), bal(), bias("WATCH"))
    assert result.action == "CONTINUE"
    assert result.challenger_allocation <= Decimal("0.05")
