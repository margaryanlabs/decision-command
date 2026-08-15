from decimal import Decimal

from veto_intelligence.event_execution_model import EventExecutionInputs, assess_event_execution


def base_inputs():
    return EventExecutionInputs(
        event_type="FOMC",
        expected_gross_edge_bps=Decimal("45"),
        normal_round_trip_cost_bps=Decimal("4"),
        observed_spread_bps=Decimal("3"),
        normal_spread_bps=Decimal("2"),
        observed_depth_ratio=Decimal("0.80"),
        expected_fill_probability=Decimal("0.95"),
        expected_partial_fill_fraction=Decimal("0.95"),
        stop_distance_bps=Decimal("25"),
        observed_gap_bps=Decimal("8"),
    )


def test_tightening_increases_cost_and_reduces_fill_probability():
    base = assess_event_execution(base_inputs())
    tight = assess_event_execution(
        base_inputs(),
        calibration_cost_adjustment=Decimal("1.4"),
        calibration_fill_adjustment=Decimal("0.8"),
        calibration_gap_buffer_bps=Decimal("4"),
    )
    assert tight.stressed_round_trip_cost_bps > base.stressed_round_trip_cost_bps
    assert tight.effective_fill_probability < base.effective_fill_probability
    assert tight.stressed_net_edge_bps < base.stressed_net_edge_bps


def test_unapproved_easing_is_ignored():
    base = assess_event_execution(base_inputs())
    attempted = assess_event_execution(
        base_inputs(),
        calibration_cost_adjustment=Decimal("0.5"),
        calibration_fill_adjustment=Decimal("1.2"),
    )
    assert attempted.stressed_round_trip_cost_bps == base.stressed_round_trip_cost_bps
    assert attempted.effective_fill_probability == base.effective_fill_probability


def test_approved_easing_can_only_apply_after_explicit_gate():
    base = assess_event_execution(base_inputs())
    eased = assess_event_execution(
        base_inputs(),
        calibration_cost_adjustment=Decimal("0.9"),
        calibration_fill_adjustment=Decimal("1.05"),
        calibration_easing_approved=True,
    )
    assert eased.stressed_round_trip_cost_bps < base.stressed_round_trip_cost_bps
    assert eased.effective_fill_probability >= base.effective_fill_probability
