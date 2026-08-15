from decimal import Decimal

from veto_intelligence.experiment_balance_auditor import BalanceAssessment
from veto_intelligence.experiment_governance import govern_experiment
from veto_intelligence.sequential_experiment_controller import ExperimentDecision
from veto_intelligence.temporal_robustness import TemporalRobustnessAssessment


def base():
    return (
        ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence"),
        BalanceAssessment("BALANCED", 100, 100, Decimal("0.05"), tuple(), "balanced"),
    )


def test_temporal_block_prevents_promotion():
    sequential, balance = base()
    temporal = TemporalRobustnessAssessment("BLOCK", 200, 6, Decimal("2.0"), Decimal("-0.2"), ("2026-W32",), "fragile")
    result = govern_experiment(sequential, balance, temporal=temporal)
    assert result.action == "PAUSE"
    assert result.challenger_allocation == Decimal("0")


def test_temporal_watch_keeps_bounded_shadow_only():
    sequential, balance = base()
    temporal = TemporalRobustnessAssessment("WATCH", 200, 6, Decimal("2.0"), Decimal("0.3"), ("2026-W32",), "thin")
    result = govern_experiment(sequential, balance, temporal=temporal)
    assert result.action == "CONTINUE"
    assert result.challenger_allocation <= Decimal("0.05")
