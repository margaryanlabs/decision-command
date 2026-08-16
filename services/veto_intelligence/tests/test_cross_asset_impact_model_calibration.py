from decimal import Decimal

from veto_intelligence.cross_asset_impact_model_calibration import ImpactCalibrationSample, calibrate_impact_model


def _samples(realized_slip="1.3", realized_impact="1.4", n=12):
    return [
        ImpactCalibrationSample(
            sample_id=f"s{i}", symbol="BTCUSDT", venue="binance", context_key="FOMC|HIGH_VOL|THIN|US",
            expected_slippage_bps=Decimal("1"), realized_slippage_bps=Decimal(realized_slip),
            expected_impact_bps=Decimal("1"), realized_impact_bps=Decimal(realized_impact),
            provenance_hash=f"p{i}",
        ) for i in range(n)
    ]


def test_systematic_underprediction_reduces_future_participation():
    result = calibrate_impact_model(samples=_samples(), symbol="BTCUSDT", venue="binance", context_key="FOMC|HIGH_VOL|THIN|US")
    assert result.state == "WATCH"
    assert result.slippage_multiplier == Decimal("1.3")
    assert result.impact_multiplier == Decimal("1.4")
    assert result.participation_multiplier < Decimal("1")


def test_well_calibrated_context_preserves_participation():
    result = calibrate_impact_model(samples=_samples("1.02", "1.01"), symbol="BTCUSDT", venue="binance", context_key="FOMC|HIGH_VOL|THIN|US")
    assert result.state == "CALIBRATED"
    assert result.participation_multiplier == Decimal("1")


def test_sparse_evidence_cannot_authorize_execution():
    result = calibrate_impact_model(samples=_samples(n=5), symbol="BTCUSDT", venue="binance", context_key="FOMC|HIGH_VOL|THIN|US")
    assert result.state == "INSUFFICIENT"
    assert result.participation_multiplier == 0


def test_wrong_context_is_not_borrowed():
    result = calibrate_impact_model(samples=_samples(), symbol="ETHUSDT", venue="binance", context_key="FOMC|HIGH_VOL|THIN|US")
    assert result.state == "INSUFFICIENT"


def test_reused_provenance_contaminates_calibration():
    samples = _samples()
    samples[1] = ImpactCalibrationSample(**{**samples[1].__dict__, "provenance_hash": samples[0].provenance_hash})
    result = calibrate_impact_model(samples=samples, symbol="BTCUSDT", venue="binance", context_key="FOMC|HIGH_VOL|THIN|US")
    assert result.state == "CONTAMINATED"
    assert result.participation_multiplier == 0


def test_multiplier_is_bounded():
    result = calibrate_impact_model(samples=_samples("8", "9"), symbol="BTCUSDT", venue="binance", context_key="FOMC|HIGH_VOL|THIN|US")
    assert result.slippage_multiplier == Decimal("3.0")
    assert result.impact_multiplier == Decimal("3.0")
