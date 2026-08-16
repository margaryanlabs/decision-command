from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_impact_model_calibration import ImpactCalibrationResult

GateAction = Literal["APPLY", "HOLD", "BLOCK"]


@dataclass(frozen=True)
class CalibratedImpactGateDecision:
    action: GateAction
    calibrated_slippage_bps: Decimal
    calibrated_impact_bps: Decimal
    participation_cap: Decimal
    reason: str


def apply_impact_calibration(
    *,
    calibration: ImpactCalibrationResult,
    base_expected_slippage_bps: Decimal,
    base_expected_impact_bps: Decimal,
    upstream_participation_cap: Decimal,
) -> CalibratedImpactGateDecision:
    """Apply exact-context calibration without ever increasing aggressiveness."""
    if base_expected_slippage_bps < 0 or base_expected_impact_bps < 0:
        raise ValueError("expected costs must be non-negative")
    if upstream_participation_cap < 0 or upstream_participation_cap > 1:
        raise ValueError("upstream_participation_cap must be within [0, 1]")

    if calibration.state == "CONTAMINATED":
        return CalibratedImpactGateDecision(
            "BLOCK", base_expected_slippage_bps, base_expected_impact_bps, Decimal("0"),
            "impact calibration evidence is contaminated",
        )
    if calibration.state == "INSUFFICIENT":
        return CalibratedImpactGateDecision(
            "HOLD", base_expected_slippage_bps, base_expected_impact_bps, Decimal("0"),
            "insufficient exact-context evidence for calibrated unwind",
        )

    return CalibratedImpactGateDecision(
        "APPLY",
        base_expected_slippage_bps * calibration.slippage_multiplier,
        base_expected_impact_bps * calibration.impact_multiplier,
        min(upstream_participation_cap, upstream_participation_cap * calibration.participation_multiplier),
        "validated context calibration applied conservatively before unwind",
    )
