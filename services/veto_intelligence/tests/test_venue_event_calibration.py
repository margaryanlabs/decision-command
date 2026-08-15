from decimal import Decimal

from veto_intelligence.event_execution_calibration import EventExecutionCalibrationObservation
from veto_intelligence.venue_event_calibration import (
    VenueEventCalibrationKey,
    calibrate_venue_event_execution,
    conservative_merge_event_calibration,
)


def obs(pred_cost="10", real_cost="16", pred_fill="0.8", real_fill="0.55", pred_gap="1", real_gap="5"):
    return EventExecutionCalibrationObservation(
        predicted_cost_bps=Decimal(pred_cost),
        realized_cost_bps=Decimal(real_cost),
        predicted_fill_probability=Decimal(pred_fill),
        realized_fill_fraction=Decimal(real_fill),
        predicted_gap_bps=Decimal(pred_gap),
        realized_gap_bps=Decimal(real_gap),
    )


def test_exact_venue_slice_can_tighten_early():
    key = VenueEventCalibrationKey("FOMC", "BINANCE", "BTCUSDT", "DEEP")
    result = calibrate_venue_event_execution(key, [obs() for _ in range(20)])
    assert result.calibration.decision == "TIGHTEN"
    assert result.calibration.cost_multiplier_adjustment >= Decimal("1")
    assert result.calibration.fill_haircut_adjustment <= Decimal("1")


def test_venue_easing_needs_large_sample():
    key = VenueEventCalibrationKey("CPI", "OKX", "BTC-USDT-SWAP", "DEEP")
    clean = [obs(pred_cost="20", real_cost="12", pred_fill="0.7", real_fill="0.8", pred_gap="2", real_gap="2") for _ in range(120)]
    result = calibrate_venue_event_execution(key, clean)
    assert result.calibration.decision != "EASE_CANDIDATE"


def test_conservative_merge_prefers_harsher_slice():
    global_key = VenueEventCalibrationKey("FOMC", "BINANCE", "BTCUSDT", "DEEP")
    venue = calibrate_venue_event_execution(global_key, [obs() for _ in range(20)])
    merged = conservative_merge_event_calibration(None, venue)
    assert merged is not None
    assert merged.cost_multiplier_adjustment == venue.calibration.cost_multiplier_adjustment
    assert merged.fill_haircut_adjustment == venue.calibration.fill_haircut_adjustment
