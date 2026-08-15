from decimal import Decimal

from veto_intelligence.cross_asset_research_question_planner import (
    ResearchUncertaintyNode,
    plan_research_questions,
)


def node(qid, uncertainty="0.8", impact="0.9", info="0.8", risk="0.02", episodes=50, hours="12", novelty="0.9", ready=True):
    return ResearchUncertaintyNode(
        question_id=qid,
        uncertainty_mass=Decimal(uncertainty),
        decision_impact=Decimal(impact),
        expected_information_gain=Decimal(info),
        estimated_risk_cost=Decimal(risk),
        expected_episodes=episodes,
        expected_hours=Decimal(hours),
        novelty=Decimal(novelty),
        prerequisite_ready=ready,
    )


def by_id(plan):
    return {x.question_id: x for x in plan.questions}


def test_high_value_question_is_planned_before_low_value():
    plan = plan_research_questions([
        node("high", uncertainty="0.95", impact="0.95", info="0.95", risk="0.01", episodes=30, hours="4"),
        node("low", uncertainty="0.2", impact="0.2", info="0.2", risk="0.025", episodes=200, hours="48"),
    ], global_research_risk_budget=Decimal("0.02"), max_questions=1)
    assert by_id(plan)["high"].state == "PLANNED"
    assert by_id(plan)["high"].proposed_risk_multiplier > 0


def test_duplicate_question_ids_fail_closed():
    plan = plan_research_questions([node("dup"), node("dup")])
    matches = [x for x in plan.questions if x.question_id == "dup"]
    assert matches
    assert all(x.state == "BLOCKED" and x.proposed_risk_multiplier == 0 for x in matches)


def test_missing_prerequisite_blocks_question():
    plan = plan_research_questions([node("blocked", ready=False)])
    decision = by_id(plan)["blocked"]
    assert decision.state == "BLOCKED"
    assert decision.proposed_risk_multiplier == 0


def test_global_budget_is_never_exceeded():
    plan = plan_research_questions([node("a"), node("b"), node("c"), node("d")], global_research_risk_budget=Decimal("0.03"))
    assert plan.used_risk_budget <= Decimal("0.03")
    assert sum(x.proposed_risk_multiplier for x in plan.questions) <= Decimal("0.03")


def test_low_information_question_is_deferred():
    plan = plan_research_questions([
        node("weak", uncertainty="0.1", impact="0.1", info="0.05", risk="0.025", episodes=300, hours="72", novelty="0.1")
    ])
    decision = by_id(plan)["weak"]
    assert decision.state == "DEFER"
    assert decision.proposed_risk_multiplier == 0


def test_per_question_cap_is_respected():
    plan = plan_research_questions([node("q", risk="0.10", episodes=5, hours="1")], max_question_risk=Decimal("0.015"))
    assert by_id(plan)["q"].proposed_risk_multiplier <= Decimal("0.015")
