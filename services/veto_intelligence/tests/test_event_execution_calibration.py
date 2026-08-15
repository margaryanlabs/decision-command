from decimal import Decimal

from veto_intelligence.event_execution_calibration import (
    EventExecutionCalibrationObservation,
    calibrate_event_execution,
)


def obs(pred_cost="10", real_cost="16", pred_fill="0.80", real_fill="0.60", pred_gap="1", real_gap="5"):
    return EventExecutionCalibrationObservation(
        predicted_cost_bps=Decimal(pred_cost),
        realized_cost_bps=Decimal(real_cost),
        predicted_fill_probability=Decimal(pred_fill),
        realized_fill_fraction=Decimal(real_fill),
        predicted_gap_bps=Decimal(pred_gap),
        realized_gap_bps=Decimal(real_gap),
    )


def test_small_sample_is_insufficient():
    result = calibrate_event_execution("FOMC", [obs()] * 10)
    assert result.decision == "INSUFFICIENT"


def test_underestimated_shock_risk_tightens_fast():
    result = calibrate_event_execution("FOMC", [obs()] * 30)
    assert result.decision == "TIGHTEN"
    assert result.cost_multiplier_adjustment >= Decimal("1")
    assert result.fill_haircut_adjustment <= Decimal("1")
    assert result.gap_buffer_bps >= Decimal("3")


def test_easing_requires_large_clean_sample_and_is_only_candidate():
    clean = [obs(pred_cost="15", real_cost="10", pred_fill="0.70", real_fill="0.80", pred_gap="2", real_gap="2")] * 140
    result = calibrate_event_execution("CPI", clean)
    assert result.decision == "EASE_CANDIDATE"
    assert result.cost_multiplier_adjustment <= Decimal("1")
    assert result.fill_haircut_adjustment >= Decimal("1")


def test_middle_case_holds_current_assumptions():
    mixed = [obs(pred_cost="10", real_cost="10", pred_fill="0.80", real_fill="0.80", pred_gap="2", real_gap="2")] * 40
    result = calibrate_event_execution("NFP", mixed)
    assert result.decision == "HOLD"
