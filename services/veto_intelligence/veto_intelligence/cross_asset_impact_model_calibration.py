from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from statistics import median
from typing import Literal, Sequence

CalibrationState = Literal["CALIBRATED", "WATCH", "INSUFFICIENT", "CONTAMINATED"]


@dataclass(frozen=True)
class ImpactCalibrationSample:
    sample_id: str
    symbol: str
    venue: str
    context_key: str
    expected_slippage_bps: Decimal
    realized_slippage_bps: Decimal
    expected_impact_bps: Decimal
    realized_impact_bps: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class ImpactCalibrationResult:
    state: CalibrationState
    slippage_multiplier: Decimal
    impact_multiplier: Decimal
    participation_multiplier: Decimal
    sample_count: int
    unique_provenance_count: int
    reason: str


def _ratio(realized: Decimal, expected: Decimal) -> Decimal:
    if expected <= 0:
        return Decimal("1") if realized <= 0 else Decimal("4")
    return max(Decimal("0"), realized / expected)


def calibrate_impact_model(
    *,
    samples: Sequence[ImpactCalibrationSample],
    symbol: str,
    venue: str,
    context_key: str,
    min_samples: int = 12,
    min_unique_provenance: int = 6,
    max_multiplier: Decimal = Decimal("3.0"),
) -> ImpactCalibrationResult:
    """Calibrate expected slippage/impact for one exact execution context.

    Calibration is intentionally conservative: only exact-context observations are
    admitted; duplicate sample/provenance identities contaminate the result; sparse
    evidence cannot reduce risk. The participation multiplier is inverse to the worst
    calibrated cost multiplier and is capped at 1, so calibration can never authorize
    more aggressive execution than the upstream plan.
    """
    admitted = [
        s for s in samples
        if s.symbol == symbol and s.venue == venue and s.context_key == context_key
    ]
    if len({s.sample_id for s in admitted}) != len(admitted):
        return ImpactCalibrationResult("CONTAMINATED", Decimal("1"), Decimal("1"), Decimal("0"), len(admitted), 0, "duplicate sample ids")
    provenances = [s.provenance_hash for s in admitted]
    if any(not p for p in provenances) or len(set(provenances)) != len(provenances):
        return ImpactCalibrationResult("CONTAMINATED", Decimal("1"), Decimal("1"), Decimal("0"), len(admitted), len(set(provenances)), "missing or reused provenance")
    if len(admitted) < min_samples or len(provenances) < min_unique_provenance:
        return ImpactCalibrationResult("INSUFFICIENT", Decimal("1"), Decimal("1"), Decimal("0"), len(admitted), len(set(provenances)), "insufficient exact-context calibration evidence")

    slip_ratios = [_ratio(s.realized_slippage_bps, s.expected_slippage_bps) for s in admitted]
    impact_ratios = [_ratio(s.realized_impact_bps, s.expected_impact_bps) for s in admitted]
    slip = min(max_multiplier, max(Decimal("1"), Decimal(str(median(slip_ratios)))))
    impact = min(max_multiplier, max(Decimal("1"), Decimal(str(median(impact_ratios)))))
    worst = max(slip, impact)
    participation = min(Decimal("1"), Decimal("1") / worst)
    state: CalibrationState = "WATCH" if worst >= Decimal("1.25") else "CALIBRATED"
    return ImpactCalibrationResult(
        state=state,
        slippage_multiplier=slip,
        impact_multiplier=impact,
        participation_multiplier=participation,
        sample_count=len(admitted),
        unique_provenance_count=len(set(provenances)),
        reason="systematic realized-vs-expected execution error calibrated for exact context",
    )
