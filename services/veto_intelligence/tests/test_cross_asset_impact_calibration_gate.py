from decimal import Decimal

from veto_intelligence.cross_asset_impact_calibration_gate import apply_impact_calibration
from veto_intelligence.cross_asset_impact_model_calibration import ImpactCalibrationResult


def test_apply_calibration_increases_cost_assumptions_and_reduces_participation():
    calibration = ImpactCalibrationResult("WATCH", Decimal("1.3"), Decimal("1.5"), Decimal("0.6666666667"), 20, 20, "ok")
    decision = apply_impact_calibration(
        calibration=calibration,
        base_expected_slippage_bps=Decimal("2"),
        base_expected_impact_bps=Decimal("1"),
        upstream_participation_cap=Decimal("0.09"),
    )
    assert decision.action == "APPLY"
    assert decision.calibrated_slippage_bps == Decimal("2.6")
    assert decision.calibrated_impact_bps == Decimal("1.5")
    assert decision.participation_cap < Decimal("0.09")


def test_calibration_never_increases_participation():
    calibration = ImpactCalibrationResult("CALIBRATED", Decimal("1"), Decimal("1"), Decimal("1"), 20, 20, "ok")
    decision = apply_impact_calibration(
        calibration=calibration,
        base_expected_slippage_bps=Decimal("1"),
        base_expected_impact_bps=Decimal("1"),
        upstream_participation_cap=Decimal("0.05"),
    )
    assert decision.participation_cap == Decimal("0.05")


def test_insufficient_calibration_holds():
    calibration = ImpactCalibrationResult("INSUFFICIENT", Decimal("1"), Decimal("1"), Decimal("0"), 4, 4, "thin")
    decision = apply_impact_calibration(
        calibration=calibration,
        base_expected_slippage_bps=Decimal("1"),
        base_expected_impact_bps=Decimal("1"),
        upstream_participation_cap=Decimal("0.05"),
    )
    assert decision.action == "HOLD"
    assert decision.participation_cap == 0


def test_contaminated_calibration_blocks():
    calibration = ImpactCalibrationResult("CONTAMINATED", Decimal("1"), Decimal("1"), Decimal("0"), 12, 1, "bad")
    decision = apply_impact_calibration(
        calibration=calibration,
        base_expected_slippage_bps=Decimal("1"),
        base_expected_impact_bps=Decimal("1"),
        upstream_participation_cap=Decimal("0.05"),
    )
    assert decision.action == "BLOCK"
    assert decision.participation_cap == 0
