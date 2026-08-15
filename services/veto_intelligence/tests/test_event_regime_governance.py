from decimal import Decimal

from veto_intelligence.event_regime_robustness import EventRegimeAssessment
from veto_intelligence.experiment_balance_auditor import BalanceAssessment
from veto_intelligence.experiment_governance import govern_experiment
from veto_intelligence.sequential_experiment_controller import ExperimentDecision


def balanced():
    return BalanceAssessment("BALANCED", 100, 100, Decimal("0.02"), tuple(), "balanced")


def promote():
    return ExperimentDecision("STOP_PROMOTE_SHADOW", "c1", Decimal("0"), Decimal("1"), "strong evidence")


def event(decision):
    return EventRegimeAssessment(decision, 120, 100, 20, Decimal("2"), Decimal("1"), Decimal("7"), Decimal("0.4"), "CPI", "event")


def test_event_block_prevents_promotion():
    result = govern_experiment(promote(), balanced(), event_robustness=event("BLOCK"))
    assert result.action == "PAUSE"
    assert result.challenger_allocation == Decimal("0")


def test_event_watch_keeps_bounded_shadow_only():
    result = govern_experiment(promote(), balanced(), event_robustness=event("WATCH"))
    assert result.action == "CONTINUE"
    assert result.challenger_allocation <= Decimal("0.05")


def test_event_pass_allows_governance_to_promote_shadow():
    result = govern_experiment(promote(), balanced(), event_robustness=event("PASS"))
    assert result.action == "PROMOTE_SHADOW"
