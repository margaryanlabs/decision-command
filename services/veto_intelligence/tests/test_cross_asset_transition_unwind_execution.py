from decimal import Decimal

from veto_intelligence.cross_asset_transition_unwind_execution import (
    UnwindLiquidity,
    build_transition_unwind_execution_plan,
)


def liquidity(**overrides):
    base = dict(
        visible_depth_usd=Decimal("100000"),
        recent_volume_usd=Decimal("200000"),
        spread_bps=Decimal("2"),
        expected_slippage_bps=Decimal("3"),
        liquidity_score=Decimal("0.8"),
        provenance_valid=True,
    )
    base.update(overrides)
    return UnwindLiquidity(**base)


def test_boundary_uses_passive_bounded_slices():
    plan = build_transition_unwind_execution_plan(
        transition_state="BOUNDARY",
        reduction_notional_usd=Decimal("12000"),
        liquidity=liquidity(),
    )
    assert plan.state == "READY"
    assert plan.slice_style == "PASSIVE"
    assert plan.participation_cap == Decimal("0.05")
    assert all(s.notional_usd <= Decimal("10000") for s in plan.slices)


def test_unstable_uses_ioc_but_remains_bounded():
    plan = build_transition_unwind_execution_plan(
        transition_state="UNSTABLE",
        reduction_notional_usd=Decimal("20000"),
        liquidity=liquidity(),
    )
    assert plan.slice_style == "IOC"
    assert plan.participation_cap == Decimal("0.08")
    assert max(s.notional_usd for s in plan.slices) <= Decimal("15000")


def test_emergency_increases_participation_without_unbounded_dump():
    plan = build_transition_unwind_execution_plan(
        transition_state="CONTAMINATED",
        reduction_notional_usd=Decimal("50000"),
        liquidity=liquidity(expected_slippage_bps=Decimal("20")),
    )
    assert plan.slice_style == "EMERGENCY_IOC"
    assert plan.participation_cap == Decimal("0.15")
    assert max(s.notional_usd for s in plan.slices) <= Decimal("25000")


def test_non_emergency_holds_when_slippage_budget_is_breached():
    plan = build_transition_unwind_execution_plan(
        transition_state="UNSTABLE",
        reduction_notional_usd=Decimal("10000"),
        liquidity=liquidity(expected_slippage_bps=Decimal("8")),
    )
    assert plan.state == "HOLD"
    assert plan.planned_reduction_usd == 0


def test_invalid_liquidity_provenance_blocks():
    plan = build_transition_unwind_execution_plan(
        transition_state="BOUNDARY",
        reduction_notional_usd=Decimal("10000"),
        liquidity=liquidity(provenance_valid=False),
    )
    assert plan.state == "BLOCK"
    assert plan.slices == ()


def test_missing_depth_holds_without_guessing():
    plan = build_transition_unwind_execution_plan(
        transition_state="UNSTABLE",
        reduction_notional_usd=Decimal("10000"),
        liquidity=liquidity(visible_depth_usd=Decimal("0")),
    )
    assert plan.state == "HOLD"
    assert plan.planned_reduction_usd == 0


def test_large_reduction_is_partial_and_requires_reobservation():
    plan = build_transition_unwind_execution_plan(
        transition_state="BOUNDARY",
        reduction_notional_usd=Decimal("250000"),
        liquidity=liquidity(),
        max_slices=3,
    )
    assert plan.state == "READY"
    assert len(plan.slices) == 3
    assert plan.remaining_reduction_usd > 0
    assert plan.planned_reduction_usd < plan.requested_reduction_usd
