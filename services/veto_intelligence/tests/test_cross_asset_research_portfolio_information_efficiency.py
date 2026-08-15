from decimal import Decimal

from veto_intelligence.cross_asset_experiment_capital_allocator import ResearchCapitalRequest
from veto_intelligence.cross_asset_research_cluster_guard import ResearchRiskFingerprint
from veto_intelligence.cross_asset_research_information_efficiency import ResearchLearningRequest, assess_information_efficiency
from veto_intelligence.cross_asset_research_portfolio_governor import govern_research_portfolio


def capital(exp):
    return ResearchCapitalRequest(
        experiment_id=exp,
        family_id="fam",
        requested_multiplier=Decimal("0.05"),
        upstream_cap=Decimal("0.05"),
        posterior_superiority=Decimal("0.98"),
        expected_net_edge_bps=Decimal("4"),
        reliability=Decimal("0.9"),
        independent_periods=5,
    )


def fp(exp):
    return ResearchRiskFingerprint(exp, "BTC", "FOMC", "BREAKOUT", "EVENT")


def learning(exp, after, risk="0.02", episodes=40, hours="24"):
    return assess_information_efficiency(
        ResearchLearningRequest(
            experiment_id=exp,
            posterior_entropy_before=Decimal("1"),
            expected_posterior_entropy_after=Decimal(after),
            decision_relevance=Decimal("1"),
            requested_risk_multiplier=Decimal(risk),
            expected_episodes_to_resolution=episodes,
            expected_hours_to_resolution=Decimal(hours),
            independent_periods=4,
        )
    )


def test_low_learning_efficiency_reduces_portfolio_allocation():
    low = learning("x", "0.9", risk="0.05", episodes=300, hours="240")
    plan = govern_research_portfolio([capital("x")], [fp("x")], information_efficiency={"x": low})
    a = plan.final_allocations[0]
    assert a.final_multiplier == a.pre_efficiency_multiplier * Decimal("0.25")


def test_high_learning_efficiency_never_raises_upstream_allocation():
    high = learning("x", "0.2", risk="0.01", episodes=30, hours="12")
    plan = govern_research_portfolio([capital("x")], [fp("x")], information_efficiency={"x": high})
    a = plan.final_allocations[0]
    assert a.final_multiplier == a.pre_efficiency_multiplier
    assert a.final_multiplier <= Decimal("0.05")


def test_missing_efficiency_assessment_fails_closed_when_layer_enabled():
    plan = govern_research_portfolio([capital("x")], [fp("x")], information_efficiency={})
    assert plan.final_allocations[0].final_multiplier == 0


def test_backward_compatible_when_information_layer_not_supplied():
    plan = govern_research_portfolio([capital("x")], [fp("x")])
    assert plan.final_allocations[0].final_multiplier > 0
