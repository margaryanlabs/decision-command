from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from statistics import median
from typing import Literal, Sequence

from .event_regime_classifier import EventType

CalibrationDecision = Literal["INSUFFICIENT", "TIGHTEN", "HOLD", "EASE_CANDIDATE"]


@dataclass(frozen=True)
class EventExecutionCalibrationObservation:
    predicted_cost_bps: Decimal
    realized_cost_bps: Decimal
    predicted_fill_probability: Decimal
    realized_fill_fraction: Decimal
    predicted_gap_bps: Decimal
    realized_gap_bps: Decimal


@dataclass(frozen=True)
class EventExecutionCalibration:
    event_type: EventType
    decision: CalibrationDecision
    sample_n: int
    cost_multiplier_adjustment: Decimal
    fill_haircut_adjustment: Decimal
    gap_buffer_bps: Decimal
    cost_underprediction_rate: Decimal
    fill_overprediction_rate: Decimal
    reason: str


def calibrate_event_execution(
    event_type: EventType,
    observations: Sequence[EventExecutionCalibrationObservation],
    *,
    min_tighten_n: int = 20,
    min_ease_n: int = 120,
) -> EventExecutionCalibration:
    """Calibrate SHADOW/PAPER shock execution assumptions conservatively.

    Underestimated risk may tighten the model after a relatively small sample. Easing
    requires a much larger sample and only returns EASE_CANDIDATE; callers must still
    pass independent holdout validation before applying less conservative assumptions.
    """
    n = len(observations)
    if n < min_tighten_n:
        return EventExecutionCalibration(event_type, "INSUFFICIENT", n, Decimal("1"), Decimal("1"), Decimal("0"), Decimal("0"), Decimal("0"), "not enough event execution observations")

    cost_ratios: list[Decimal] = []
    fill_ratios: list[Decimal] = []
    gap_errors: list[Decimal] = []
    cost_under = 0
    fill_over = 0
    for o in observations:
        if o.predicted_cost_bps > 0:
            ratio = max(Decimal("0.25"), o.realized_cost_bps / o.predicted_cost_bps)
            cost_ratios.append(ratio)
            if o.realized_cost_bps > o.predicted_cost_bps:
                cost_under += 1
        if o.predicted_fill_probability > 0:
            ratio = max(Decimal("0"), min(Decimal("2"), o.realized_fill_fraction / o.predicted_fill_probability))
            fill_ratios.append(ratio)
            if o.realized_fill_fraction < o.predicted_fill_probability:
                fill_over += 1
        gap_errors.append(max(Decimal("0"), o.realized_gap_bps - o.predicted_gap_bps))

    cost_under_rate = Decimal(cost_under) / Decimal(n)
    fill_over_rate = Decimal(fill_over) / Decimal(n)
    median_cost_ratio = Decimal(str(median(cost_ratios))) if cost_ratios else Decimal("1")
    median_fill_ratio = Decimal(str(median(fill_ratios))) if fill_ratios else Decimal("1")
    sorted_gap = sorted(gap_errors)
    p90_gap = sorted_gap[min(len(sorted_gap) - 1, int((len(sorted_gap) - 1) * 0.90))] if sorted_gap else Decimal("0")

    # Tightening is asymmetric and may happen quickly when the model is optimistic.
    if cost_under_rate >= Decimal("0.55") or fill_over_rate >= Decimal("0.55") or p90_gap >= Decimal("3"):
        cost_adj = max(Decimal("1"), min(Decimal("2.5"), median_cost_ratio * Decimal("1.10")))
        fill_adj = min(Decimal("1"), max(Decimal("0.50"), median_fill_ratio * Decimal("0.95")))
        return EventExecutionCalibration(event_type, "TIGHTEN", n, cost_adj, fill_adj, p90_gap, cost_under_rate, fill_over_rate, "shadow outcomes show execution risk was systematically underestimated")

    # Less conservative assumptions are only nominated, never auto-applied.
    if n >= min_ease_n and cost_under_rate <= Decimal("0.25") and fill_over_rate <= Decimal("0.25") and p90_gap <= Decimal("1"):
        cost_adj = max(Decimal("0.85"), min(Decimal("1"), median_cost_ratio))
        fill_adj = min(Decimal("1.05"), max(Decimal("1"), median_fill_ratio))
        return EventExecutionCalibration(event_type, "EASE_CANDIDATE", n, cost_adj, fill_adj, p90_gap, cost_under_rate, fill_over_rate, "large shadow sample suggests current assumptions may be overly conservative; independent holdout is still required")

    return EventExecutionCalibration(event_type, "HOLD", n, Decimal("1"), Decimal("1"), p90_gap, cost_under_rate, fill_over_rate, "current event execution assumptions remain appropriately conservative")
