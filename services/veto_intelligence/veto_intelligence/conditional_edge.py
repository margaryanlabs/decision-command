from __future__ import annotations

from dataclasses import dataclass
from math import sqrt
from statistics import mean, median
from typing import Iterable, Mapping


CONDITIONAL_EDGE_VERSION = "conditional-edge-v1"


@dataclass(frozen=True, slots=True)
class EdgeCondition:
    feature: str
    minimum: float | None = None
    maximum: float | None = None

    def matches(self, value: float | None) -> bool:
        if value is None:
            return False
        if self.minimum is not None and value < self.minimum:
            return False
        if self.maximum is not None and value > self.maximum:
            return False
        return True


@dataclass(frozen=True, slots=True)
class ConditionalObservation:
    observation_id: str
    regime: str
    features: Mapping[str, float]
    forward_return_bps: float
    direction: str = "LONG"
    estimated_cost_bps: float = 0.0
    period: str = ""

    @property
    def net_directional_return_bps(self) -> float:
        gross = self.forward_return_bps if self.direction.upper() == "LONG" else -self.forward_return_bps
        return gross - self.estimated_cost_bps


@dataclass(frozen=True, slots=True)
class ConditionalEdgeResult:
    available: bool
    sample_size: int
    mean_edge_bps: float | None
    median_edge_bps: float | None
    win_rate: float | None
    downside_p10_bps: float | None
    standard_error_bps: float | None
    confidence_interval_95_bps: tuple[float, float] | None
    profit_factor: float | None
    regimes: tuple[str, ...]
    periods: tuple[str, ...]
    conditions: tuple[EdgeCondition, ...]
    confidence: str
    methodology_version: str = CONDITIONAL_EDGE_VERSION


def _percentile(values: list[float], p: float) -> float:
    ordered = sorted(values)
    if not ordered:
        raise ValueError("percentile requires values")
    index = (len(ordered) - 1) * p
    low = int(index)
    high = min(len(ordered) - 1, low + 1)
    fraction = index - low
    return ordered[low] * (1 - fraction) + ordered[high] * fraction


def _standard_error(values: list[float]) -> float | None:
    if len(values) < 2:
        return None
    m = mean(values)
    variance = sum((value - m) ** 2 for value in values) / (len(values) - 1)
    return sqrt(variance / len(values))


def evaluate_conditional_edge(
    observations: Iterable[ConditionalObservation],
    *,
    conditions: Iterable[EdgeCondition],
    regimes: Iterable[str] = (),
    minimum_sample: int = 50,
    maximum_condition_count: int = 6,
) -> ConditionalEdgeResult:
    condition_rows = tuple(conditions)
    if len(condition_rows) > maximum_condition_count:
        raise ValueError("too many simultaneous conditions; reduce data-snooping risk")
    regime_filter = {value.upper() for value in regimes if value}

    selected: list[ConditionalObservation] = []
    for row in observations:
        if regime_filter and row.regime.upper() not in regime_filter:
            continue
        if all(condition.matches(row.features.get(condition.feature)) for condition in condition_rows):
            selected.append(row)

    values = [row.net_directional_return_bps for row in selected]
    if len(values) < minimum_sample:
        return ConditionalEdgeResult(
            available=False,
            sample_size=len(values),
            mean_edge_bps=None,
            median_edge_bps=None,
            win_rate=None,
            downside_p10_bps=None,
            standard_error_bps=None,
            confidence_interval_95_bps=None,
            profit_factor=None,
            regimes=tuple(sorted({row.regime for row in selected})),
            periods=tuple(sorted({row.period for row in selected if row.period})),
            conditions=condition_rows,
            confidence="INSUFFICIENT_SAMPLE",
        )

    m = mean(values)
    se = _standard_error(values)
    interval = None if se is None else (m - 1.96 * se, m + 1.96 * se)
    wins = [value for value in values if value > 0]
    losses = [value for value in values if value < 0]
    gross_profit = sum(wins)
    gross_loss = abs(sum(losses))
    win_rate = len(wins) / len(values)

    # Confidence is intentionally conservative. A positive mean with a 95%
    # interval crossing zero remains research evidence, not a proven edge.
    if interval is not None and interval[0] > 0 and len(values) >= 200:
        confidence = "HIGH"
    elif interval is not None and interval[0] > 0:
        confidence = "MODERATE"
    else:
        confidence = "LOW"

    return ConditionalEdgeResult(
        available=True,
        sample_size=len(values),
        mean_edge_bps=round(m, 4),
        median_edge_bps=round(median(values), 4),
        win_rate=round(win_rate, 4),
        downside_p10_bps=round(_percentile(values, 0.10), 4),
        standard_error_bps=None if se is None else round(se, 4),
        confidence_interval_95_bps=None
        if interval is None
        else (round(interval[0], 4), round(interval[1], 4)),
        profit_factor=None if gross_loss <= 0 else round(gross_profit / gross_loss, 4),
        regimes=tuple(sorted({row.regime for row in selected})),
        periods=tuple(sorted({row.period for row in selected if row.period})),
        conditions=condition_rows,
        confidence=confidence,
    )
