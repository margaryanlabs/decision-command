from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import exp, log
from typing import Iterable, Literal

DriftState = Literal["STABLE", "WATCH", "RECALIBRATE", "INSUFFICIENT", "CONTAMINATED"]


@dataclass(frozen=True)
class CalibrationObservation:
    sample_id: str
    age_hours: Decimal
    expected_slippage_bps: Decimal
    realized_slippage_bps: Decimal
    expected_impact_bps: Decimal
    realized_impact_bps: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class CalibrationDriftAssessment:
    state: DriftState
    effective_sample_weight: Decimal
    recent_multiplier: Decimal
    historical_multiplier: Decimal
    drift_ratio: Decimal
    old_weight_share: Decimal
    recommended_participation_multiplier: Decimal
    reason: str


def _weighted_mean(values: list[tuple[Decimal, Decimal]]) -> Decimal:
    weight = sum((w for _, w in values), Decimal("0"))
    if weight <= 0:
        return Decimal("0")
    return sum((v * w for v, w in values), Decimal("0")) / weight


def assess_impact_calibration_drift(
    observations: Iterable[CalibrationObservation],
    *,
    half_life_hours: Decimal = Decimal("168"),
    min_effective_weight: Decimal = Decimal("4"),
    watch_drift_ratio: Decimal = Decimal("0.20"),
    recalibrate_drift_ratio: Decimal = Decimal("0.40"),
    recent_window_hours: Decimal = Decimal("72"),
) -> CalibrationDriftAssessment:
    """Detect structural change in execution impact calibration with exponential forgetting.

    Old observations decay exponentially by age. Recent and historical correction
    multipliers are compared; material disagreement moves the model into WATCH or
    RECALIBRATE. This gate is conservative: it never increases participation above 1.
    """
    obs = list(observations)
    if half_life_hours <= 0 or recent_window_hours <= 0:
        raise ValueError("half-life and recent window must be positive")
    if not obs:
        return CalibrationDriftAssessment(
            "INSUFFICIENT", Decimal("0"), Decimal("1"), Decimal("1"), Decimal("0"),
            Decimal("0"), Decimal("0"), "no calibration observations",
        )

    sample_ids = [o.sample_id for o in obs]
    provenance = [o.provenance_hash for o in obs]
    if len(set(sample_ids)) != len(sample_ids) or len(set(provenance)) != len(provenance):
        return CalibrationDriftAssessment(
            "CONTAMINATED", Decimal("0"), Decimal("1"), Decimal("1"), Decimal("0"),
            Decimal("0"), Decimal("0"), "duplicate sample or provenance detected",
        )

    ln2 = Decimal(str(log(2)))
    weighted: list[tuple[CalibrationObservation, Decimal, Decimal]] = []
    for o in obs:
        if o.age_hours < 0:
            return CalibrationDriftAssessment(
                "CONTAMINATED", Decimal("0"), Decimal("1"), Decimal("1"), Decimal("0"),
                Decimal("0"), Decimal("0"), "future-dated calibration observation",
            )
        if o.expected_slippage_bps <= 0 or o.expected_impact_bps <= 0:
            continue
        age_ratio = float((ln2 * o.age_hours) / half_life_hours)
        weight = Decimal(str(exp(-age_ratio)))
        slip_ratio = o.realized_slippage_bps / o.expected_slippage_bps
        impact_ratio = o.realized_impact_bps / o.expected_impact_bps
        correction = max(Decimal("1"), slip_ratio, impact_ratio)
        weighted.append((o, weight, correction))

    effective = sum((w for _, w, _ in weighted), Decimal("0"))
    if effective < min_effective_weight:
        return CalibrationDriftAssessment(
            "INSUFFICIENT", effective, Decimal("1"), Decimal("1"), Decimal("0"),
            Decimal("0"), Decimal("0"), "effective decayed sample weight is too small",
        )

    recent_pairs = [(corr, w) for o, w, corr in weighted if o.age_hours <= recent_window_hours]
    old_pairs = [(corr, w) for o, w, corr in weighted if o.age_hours > recent_window_hours]
    if not recent_pairs or not old_pairs:
        return CalibrationDriftAssessment(
            "INSUFFICIENT", effective, Decimal("1"), Decimal("1"), Decimal("0"),
            Decimal("0"), Decimal("0"), "need both recent and historical evidence",
        )

    recent = _weighted_mean(recent_pairs)
    historical = _weighted_mean(old_pairs)
    denom = max(historical, Decimal("0.0001"))
    drift = abs(recent - historical) / denom
    old_weight = sum((w for _, w in old_pairs), Decimal("0"))
    old_share = old_weight / effective if effective > 0 else Decimal("0")

    worst = max(Decimal("1"), recent, historical)
    participation = min(Decimal("1"), Decimal("1") / worst)

    if drift >= recalibrate_drift_ratio:
        return CalibrationDriftAssessment(
            "RECALIBRATE", effective, recent, historical, drift, old_share,
            participation * Decimal("0.50"),
            "structural break detected; recalibrate with fresh context-specific evidence",
        )
    if drift >= watch_drift_ratio:
        return CalibrationDriftAssessment(
            "WATCH", effective, recent, historical, drift, old_share,
            participation * Decimal("0.75"),
            "calibration is drifting; reduce participation and collect fresh evidence",
        )
    return CalibrationDriftAssessment(
        "STABLE", effective, recent, historical, drift, old_share, participation,
        "recent and historical impact curves remain aligned",
    )
