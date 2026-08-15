from decimal import Decimal

from veto_intelligence.cross_asset_research_information_efficiency import (
    ResearchLearningRequest,
    assess_information_efficiency,
    rank_information_efficiency,
)


def req(exp, before="1", after="0.3", relevance="1", risk="0.02", episodes=40, hours="24", periods=4):
    return ResearchLearningRequest(
        experiment_id=exp,
        posterior_entropy_before=Decimal(before),
        expected_posterior_entropy_after=Decimal(after),
        decision_relevance=Decimal(relevance),
        requested_risk_multiplier=Decimal(risk),
        expected_episodes_to_resolution=episodes,
        expected_hours_to_resolution=Decimal(hours),
        independent_periods=periods,
    )


def test_high_information_experiment_gets_full_efficiency_cap():
    a = assess_information_efficiency(req("fast", after="0.2", risk="0.01", episodes=30, hours="12"))
    assert a.state == "HIGH"
    assert a.research_cap_multiplier == Decimal("1.00")


def test_slow_expensive_low_learning_experiment_is_penalized():
    a = assess_information_efficiency(req("slow", after="0.9", risk="0.05", episodes=300, hours="240"))
    assert a.state == "LOW"
    assert a.research_cap_multiplier == Decimal("0.25")


def test_low_decision_relevance_prevents_fake_efficiency():
    a = assess_information_efficiency(req("irrelevant", after="0.1", relevance="0.05"))
    assert a.state == "LOW"


def test_incomplete_inputs_fail_closed():
    a = assess_information_efficiency(req("bad", before="0"))
    assert a.state == "INSUFFICIENT"
    assert a.research_cap_multiplier == 0


def test_rank_prefers_more_information_per_unit_cost():
    ranked = rank_information_efficiency([
        req("slow", after="0.6", risk="0.04", episodes=160, hours="120"),
        req("fast", after="0.2", risk="0.01", episodes=30, hours="12"),
    ])
    assert ranked[0].experiment_id == "fast"
