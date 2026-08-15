from decimal import Decimal

from veto_intelligence.cross_asset_resilience_redesign_planner import ResilienceCandidate, plan_resilience_redesign


def c(action_id, kind, risk_gain, strategy_gain="0.10", research="0.01", implementation="0.02", independence="0.90", ready=True):
    return ResilienceCandidate(
        action_id=action_id,
        kind=kind,
        target_root_id="macro-root",
        expected_strategy_loss_reduction=Decimal(strategy_gain),
        expected_risk_weight_loss_reduction=Decimal(risk_gain),
        research_risk_cost=Decimal(research),
        implementation_cost=Decimal(implementation),
        independence_score=Decimal(independence),
        prerequisite_ready=ready,
    )


def test_duplicate_actions_fail_closed():
    plan = plan_resilience_redesign([c("a", "ADD_PROVIDER", "0.20"), c("a", "ADD_ALTERNATE_PATH", "0.20")])
    assert plan.state == "INSUFFICIENT"
    assert not plan.selected


def test_low_independence_candidate_is_rejected():
    plan = plan_resilience_redesign([c("a", "ADD_PROVIDER", "0.50", independence="0.40")])
    assert plan.state == "INSUFFICIENT"


def test_budget_exhaustion_blocks_expensive_candidate():
    plan = plan_resilience_redesign([c("a", "ADD_PROVIDER", "0.50", research="0.06")], max_research_risk=Decimal("0.05"))
    assert plan.state == "INSUFFICIENT"


def test_minimal_bounded_set_reaches_target():
    plan = plan_resilience_redesign(
        [
            c("provider-b", "ADD_PROVIDER", "0.18", strategy_gain="0.12", research="0.01"),
            c("alt-path", "ADD_ALTERNATE_PATH", "0.20", strategy_gain="0.15", research="0.012"),
            c("weak", "SPLIT_STRATEGY_DEPENDENCY", "0.05", strategy_gain="0.03", research="0.015"),
        ],
        target_risk_weight_loss_reduction=Decimal("0.30"),
    )
    assert plan.state == "READY"
    assert len(plan.selected) == 2
    assert {x.action_id for x in plan.selected} == {"provider-b", "alt-path"}
    assert plan.total_research_risk_cost <= Decimal("0.05")


def test_partial_when_candidates_help_but_do_not_reach_target():
    plan = plan_resilience_redesign([c("a", "ADD_PROVIDER", "0.10")], target_risk_weight_loss_reduction=Decimal("0.30"))
    assert plan.state == "PARTIAL"
    assert plan.selected[0].action_id == "a"
