from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_impact_calibration_drift import CalibrationDriftAssessment

GateAction = Literal["KEEP", "REDUCE", "HOLD", "BLOCK"]


@dataclass(frozen=True)
class ImpactCalibrationDriftGateDecision:
    action: GateAction
    participation_cap: Decimal
    reason: str


def govern_impact_calibration_drift(
    *,
    assessment: CalibrationDriftAssessment,
    upstream_participation_cap: Decimal,
) -> ImpactCalibrationDriftGateDecision:
    if upstream_participation_cap < 0 or upstream_participation_cap > 1:
        raise ValueError("upstream_participation_cap must be within [0, 1]")

    if assessment.state == "CONTAMINATED":
        return ImpactCalibrationDriftGateDecision("BLOCK", Decimal("0"), "calibration evidence is contaminated")
    if assessment.state == "INSUFFICIENT":
        return ImpactCalibrationDriftGateDecision("HOLD", Decimal("0"), "fresh calibration evidence is insufficient")
    if assessment.state == "RECALIBRATE":
        return ImpactCalibrationDriftGateDecision("HOLD", Decimal("0"), "structural break requires context-specific recalibration")
    if assessment.state == "WATCH":
        cap = min(upstream_participation_cap, upstream_participation_cap * assessment.recommended_participation_multiplier)
        return ImpactCalibrationDriftGateDecision("REDUCE", cap, "impact model is drifting; reduce participation")

    cap = min(upstream_participation_cap, upstream_participation_cap * assessment.recommended_participation_multiplier)
    return ImpactCalibrationDriftGateDecision("KEEP", cap, "impact calibration remains stable")
