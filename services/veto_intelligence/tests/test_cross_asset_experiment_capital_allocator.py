from decimal import Decimal

from veto_intelligence.cross_asset_experiment_capital_allocator import (
    ResearchCapitalRequest,
    allocate_research_capital,
)


def req(exp, fam, requested="0.05", upstream="0.05", posterior="0.97", edge="4", reliability="0.9", periods=5, status="ACTIVE"):
    return ResearchCapitalRequest(
        experiment_id=exp,
        family_id=fam,
        requested_multiplier=Decimal(requested),
        upstream_cap=Decimal(upstream),
        posterior_superiority=Decimal(posterior),
        expected_net_edge_bps=Decimal(edge),
        reliability=Decimal(reliability),
        independent_periods=periods,
        status=status,
    )


def by_id(plan):
    return {x.experiment_id: x for x in plan.allocations}


def test_global_budget_never_exceeded():
    plan = allocate_research_capital([req("a", "f1"), req("b", "f2"), req("c", "f3"), req("d", "f4")])
    assert plan.used_budget == Decimal("0.15")
    assert sum(x.allocated_multiplier for x in plan.allocations) == Decimal("0.15")
    assert plan.remaining_budget == Decimal("0.00")


def test_family_budget_prevents_one_family_from_consuming_pool():
    plan = allocate_research_capital([req("a", "same"), req("b", "same"), req("c", "other")])
    allocations = by_id(plan)
    assert allocations["a"].allocated_multiplier + allocations["b"].allocated_multiplier == Decimal("0.08")
    assert allocations["c"].allocated_multiplier == Decimal("0.05")


def test_harm_and_futility_receive_zero():
    plan = allocate_research_capital([req("harm", "f", status="HARM"), req("futile", "f2", status="FUTILITY")])
    allocations = by_id(plan)
    assert allocations["harm"].allocated_multiplier == 0
    assert allocations["futile"].allocated_multiplier == 0


def test_allocator_never_raises_upstream_cap():
    plan = allocate_research_capital([req("a", "f", requested="0.05", upstream="0.015")])
    allocation = by_id(plan)["a"]
    assert allocation.allocated_multiplier == Decimal("0.015")
    assert allocation.state == "PARTIAL"


def test_watch_and_confirm_only_have_stricter_caps():
    plan = allocate_research_capital([
        req("watch", "f1", status="WATCH"),
        req("confirm", "f2", status="CONFIRM_ONLY"),
    ])
    allocations = by_id(plan)
    assert allocations["watch"].allocated_multiplier <= Decimal("0.025")
    assert allocations["confirm"].allocated_multiplier <= Decimal("0.02")


def test_stronger_experiment_wins_when_global_budget_is_tight():
    plan = allocate_research_capital(
        [
            req("strong", "f1", requested="0.05", posterior="0.99", edge="5", reliability="0.95"),
            req("weak", "f2", requested="0.05", posterior="0.80", edge="1.5", reliability="0.60"),
        ],
        global_budget=Decimal("0.05"),
    )
    allocations = by_id(plan)
    assert allocations["strong"].allocated_multiplier == Decimal("0.05")
    assert allocations["weak"].allocated_multiplier == Decimal("0")


def test_low_quality_experiment_is_zero_even_when_budget_exists():
    plan = allocate_research_capital([
        req("weak", "f", posterior="0.55", edge="0.2", reliability="0.20", periods=1)
    ])
    allocation = by_id(plan)["weak"]
    assert allocation.state == "ZERO"
    assert allocation.allocated_multiplier == 0


def test_duplicate_experiment_id_is_fail_closed_for_every_duplicate():
    plan = allocate_research_capital([req("dup", "f1"), req("dup", "f2")])
    matches = [x for x in plan.allocations if x.experiment_id == "dup"]
    assert len(matches) == 2
    assert all(x.state == "BLOCKED" for x in matches)
    assert all(x.allocated_multiplier == 0 for x in matches)
    assert plan.used_budget == 0
