from decimal import Decimal

from veto_intelligence.cross_asset_impact_calibration_drift import (
    CalibrationObservation,
    assess_impact_calibration_drift,
)


def _obs(i: int, age: str, realized: str, provenance: str | None = None):
    return CalibrationObservation(
        sample_id=f"s{i}", age_hours=Decimal(age),
        expected_slippage_bps=Decimal("1"), realized_slippage_bps=Decimal(realized),
        expected_impact_bps=Decimal("1"), realized_impact_bps=Decimal(realized),
        provenance_hash=provenance or f"p{i}",
    )


def test_stable_when_recent_and_history_align():
    observations = [
        _obs(1, "12", "1.12"), _obs(2, "24", "1.08"), _obs(3, "48", "1.10"),
        _obs(4, "96", "1.11"), _obs(5, "120", "1.09"), _obs(6, "144", "1.10"),
    ]
    result = assess_impact_calibration_drift(observations, min_effective_weight=Decimal("3"))
    assert result.state == "STABLE"
    assert result.recommended_participation_multiplier <= 1


def test_watch_on_material_drift():
    observations = [
        _obs(1, "12", "1.35"), _obs(2, "24", "1.30"), _obs(3, "48", "1.32"),
        _obs(4, "96", "1.05"), _obs(5, "120", "1.05"), _obs(6, "144", "1.05"),
    ]
    result = assess_impact_calibration_drift(observations, min_effective_weight=Decimal("3"))
    assert result.state == "WATCH"
    assert result.recommended_participation_multiplier < Decimal("1")


def test_recalibrate_on_structural_break():
    observations = [
        _obs(1, "8", "1.70"), _obs(2, "20", "1.65"), _obs(3, "40", "1.60"),
        _obs(4, "96", "1.05"), _obs(5, "120", "1.02"), _obs(6, "144", "1.04"),
    ]
    result = assess_impact_calibration_drift(observations, min_effective_weight=Decimal("3"))
    assert result.state == "RECALIBRATE"
    assert result.recommended_participation_multiplier < Decimal("0.5")


def test_duplicate_provenance_contaminates():
    observations = [
        _obs(1, "12", "1.1", "same"), _obs(2, "24", "1.1", "same"),
        _obs(3, "96", "1.1"), _obs(4, "120", "1.1"),
    ]
    result = assess_impact_calibration_drift(observations, min_effective_weight=Decimal("2"))
    assert result.state == "CONTAMINATED"
    assert result.recommended_participation_multiplier == 0


def test_old_evidence_decays_and_can_become_insufficient():
    observations = [
        _obs(1, "500", "1.1"), _obs(2, "520", "1.1"),
        _obs(3, "540", "1.1"), _obs(4, "10", "1.1"),
    ]
    result = assess_impact_calibration_drift(observations, half_life_hours=Decimal("48"))
    assert result.state == "INSUFFICIENT"
