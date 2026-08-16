from decimal import Decimal

from veto_intelligence.cross_asset_impact_calibration_drift import CalibrationDriftAssessment
from veto_intelligence.cross_asset_impact_calibration_drift_gate import govern_impact_calibration_drift


def _assessment(state: str, multiplier: str = "1"):
    return CalibrationDriftAssessment(
        state=state, effective_sample_weight=Decimal("5"), recent_multiplier=Decimal("1.1"),
        historical_multiplier=Decimal("1.0"), drift_ratio=Decimal("0.1"), old_weight_share=Decimal("0.5"),
        recommended_participation_multiplier=Decimal(multiplier), reason="x",
    )


def test_stable_never_increases_upstream_cap():
    result = govern_impact_calibration_drift(
        assessment=_assessment("STABLE", "0.9"), upstream_participation_cap=Decimal("0.08")
    )
    assert result.action == "KEEP"
    assert result.participation_cap == Decimal("0.072")


def test_watch_reduces_participation():
    result = govern_impact_calibration_drift(
        assessment=_assessment("WATCH", "0.5"), upstream_participation_cap=Decimal("0.08")
    )
    assert result.action == "REDUCE"
    assert result.participation_cap == Decimal("0.04")


def test_recalibrate_holds_execution():
    result = govern_impact_calibration_drift(
        assessment=_assessment("RECALIBRATE", "0.4"), upstream_participation_cap=Decimal("0.08")
    )
    assert result.action == "HOLD"
    assert result.participation_cap == 0


def test_insufficient_holds_and_contaminated_blocks():
    insufficient = govern_impact_calibration_drift(
        assessment=_assessment("INSUFFICIENT", "0"), upstream_participation_cap=Decimal("0.08")
    )
    contaminated = govern_impact_calibration_drift(
        assessment=_assessment("CONTAMINATED", "0"), upstream_participation_cap=Decimal("0.08")
    )
    assert insufficient.action == "HOLD" and insufficient.participation_cap == 0
    assert contaminated.action == "BLOCK" and contaminated.participation_cap == 0
