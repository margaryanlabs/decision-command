from decimal import Decimal

from veto_intelligence.controlled_unwind import UnwindPosition
from veto_intelligence.cross_asset_transition_order_lifecycle import (
    RestingOrder,
    govern_transition_order_lifecycle,
)


def _position(notional="1000"):
    return UnwindPosition(
        exchange="binance", symbol="BTCUSDT", side="LONG",
        notional_usd=Decimal(notional), liquidation_distance_fraction=Decimal("0.25"),
        liquidity_score=Decimal("0.9"), marginal_risk_fraction=Decimal("0.2"),
        expected_exit_slippage_bps=Decimal("2"),
    )


def test_boundary_cancels_aggressive_entry_and_add_but_preserves_protection():
    orders = (
        RestingOrder("e1", "BTCUSDT", "ENTRY", "AGGRESSIVE", False),
        RestingOrder("a1", "BTCUSDT", "ADD", "PASSIVE", False),
        RestingOrder("s1", "BTCUSDT", "STOP_LOSS", "AGGRESSIVE", True),
        RestingOrder("t1", "BTCUSDT", "TAKE_PROFIT", "PASSIVE", True),
    )
    result = govern_transition_order_lifecycle(
        transition_state="BOUNDARY", resting_orders=orders, positions=(_position(),),
        equity_usd=Decimal("1000"), current_effective_leverage=Decimal("1.0"),
    )
    assert result.action == "DEFEND"
    assert set(result.cancel_order_ids) == {"e1", "a1"}
    assert set(result.preserve_protective_order_ids) == {"s1", "t1"}
    assert result.allow_add_to_position is False
    assert result.unwind_plan is None


def test_boundary_deleverages_only_when_above_target():
    result = govern_transition_order_lifecycle(
        transition_state="BOUNDARY", resting_orders=(), positions=(_position("1800"),),
        equity_usd=Decimal("1000"), current_effective_leverage=Decimal("1.8"),
    )
    assert result.unwind_plan is not None
    assert result.unwind_plan.planned_reduction_usd > 0


def test_unstable_blocks_new_risk_and_builds_controlled_unwind():
    orders = (
        RestingOrder("e1", "BTCUSDT", "ENTRY", "PASSIVE", False),
        RestingOrder("x1", "BTCUSDT", "EXIT", "PASSIVE", True),
        RestingOrder("s1", "BTCUSDT", "STOP_LOSS", "AGGRESSIVE", True),
    )
    result = govern_transition_order_lifecycle(
        transition_state="UNSTABLE", resting_orders=orders, positions=(_position("1600"),),
        equity_usd=Decimal("1000"), current_effective_leverage=Decimal("1.6"),
    )
    assert result.action == "DE_RISK"
    assert result.allow_new_entries is False
    assert result.allow_add_to_position is False
    assert "e1" in result.cancel_order_ids
    assert "x1" not in result.cancel_order_ids
    assert "s1" in result.preserve_protective_order_ids
    assert result.unwind_plan is not None


def test_contaminated_requests_emergency_unwind_without_cancelling_stops():
    orders = (
        RestingOrder("e1", "BTCUSDT", "ENTRY", "AGGRESSIVE", False),
        RestingOrder("s1", "BTCUSDT", "STOP_LOSS", "AGGRESSIVE", True),
    )
    result = govern_transition_order_lifecycle(
        transition_state="CONTAMINATED", resting_orders=orders, positions=(_position(),),
        equity_usd=Decimal("1000"), current_effective_leverage=Decimal("1"),
    )
    assert result.action == "EMERGENCY_UNWIND"
    assert result.target_effective_leverage == Decimal("0")
    assert "s1" in result.preserve_protective_order_ids
    assert "s1" not in result.cancel_order_ids
    assert result.unwind_plan is not None


def test_duplicate_orders_fail_closed():
    orders = (
        RestingOrder("dup", "BTCUSDT", "ENTRY", "PASSIVE", False),
        RestingOrder("dup", "BTCUSDT", "STOP_LOSS", "PASSIVE", True),
    )
    try:
        govern_transition_order_lifecycle(
            transition_state="BOUNDARY", resting_orders=orders, positions=(),
            equity_usd=Decimal("1000"), current_effective_leverage=Decimal("0"),
        )
    except ValueError:
        pass
    else:
        raise AssertionError("duplicate order ids must be rejected")
