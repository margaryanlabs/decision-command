from decimal import Decimal

from veto_intelligence.cross_asset_research_capital_rebalancer import (
    ResearchRebalanceRequest,
    rebalance_research_capital,
)


def req(exp, prev, target, quality="0.8", status="ACTIVE"):
    return ResearchRebalanceRequest(
        experiment_id=exp,
        previous_multiplier=Decimal(prev),
        target_multiplier=Decimal(target),
        quality_score=Decimal(quality),
        status=status,
    )


def by_id(plan):
    return {x.experiment_id: x for x in plan.decisions}


def test_harm_reclaims_risk_immediately_without_turnover_limit():
    plan = rebalance_research_capital([
        req("bad", "0.05", "0.05", status="HARM"),
        req("good", "0.05", "0.05"),
    ], max_increase_turnover=Decimal("0"))
    decisions = by_id(plan)
    assert decisions["bad"].final_multiplier == 0
    assert decisions["bad"].decrease_applied == Decimal("0.05")
    assert decisions["good"].final_multiplier == Decimal("0.05")


def test_new_increases_are_bounded_by_turnover_budget():
    plan = rebalance_research_capital([
        req("new", "0", "0.05", quality="0.99"),
    ], max_increase_turnover=Decimal("0.02"))
    decision = by_id(plan)["new"]
    assert decision.final_multiplier == Decimal("0.02")
    assert plan.increase_turnover_used == Decimal("0.02")


def test_stronger_candidate_receives_turnover_before_weaker_candidate():
    plan = rebalance_research_capital([
        req("strong", "0", "0.05", quality="0.95"),
        req("weak", "0", "0.05", quality="0.50"),
    ], max_increase_turnover=Decimal("0.05"), global_budget=Decimal("0.05"))
    decisions = by_id(plan)
    assert decisions["strong"].final_multiplier == Decimal("0.05")
    assert decisions["weak"].final_multiplier == Decimal("0")


def test_existing_allocation_reduces_to_lower_target_immediately():
    plan = rebalance_research_capital([
        req("a", "0.05", "0.02"),
    ], max_increase_turnover=Decimal("0"))
    decision = by_id(plan)["a"]
    assert decision.final_multiplier == Decimal("0.02")
    assert decision.decrease_applied == Decimal("0.03")


def test_global_budget_is_never_exceeded_even_if_previous_portfolio_is_too_large():
    plan = rebalance_research_capital([
        req("a", "0.08", "0.08", quality="0.9"),
        req("b", "0.08", "0.08", quality="0.4"),
    ], global_budget=Decimal("0.10"), max_increase_turnover=Decimal("0"))
    assert plan.final_total_multiplier == Decimal("0.10")
    assert by_id(plan)["a"].final_multiplier >= by_id(plan)["b"].final_multiplier


def test_duplicate_ids_fail_closed_at_cycle_level():
    try:
        rebalance_research_capital([req("dup", "0", "0.01"), req("dup", "0", "0.01")])
    except ValueError:
        pass
    else:
        raise AssertionError("duplicate ids must fail closed")
