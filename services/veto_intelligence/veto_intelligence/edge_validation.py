from __future__ import annotations

from dataclasses import dataclass, field
from math import sqrt
from statistics import mean
from typing import Iterable, Literal

Decision = Literal["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"]
Regime = Literal["TREND", "RANGE", "HIGH_VOL", "LOW_VOL", "EVENT", "UNKNOWN"]


@dataclass(slots=True, frozen=True)
class ReplayObservation:
    decision: Decision
    forward_return_bps: float
    score: float
    confidence: float
    estimated_cost_bps: float = 0.0
    regime: Regime = "UNKNOWN"
    symbol: str = ""
    candidate_direction: str | None = None

    @property
    def counterfactual_return_bps(self) -> float | None:
        if self.candidate_direction not in ("long", "short"):
            return None
        sign = 1 if self.candidate_direction == "long" else -1
        return sign * self.forward_return_bps - self.estimated_cost_bps

    @property
    def directional_return_bps(self) -> float | None:
        if self.decision == "ENTER_LONG":
            return self.forward_return_bps - self.estimated_cost_bps
        if self.decision == "ENTER_SHORT":
            return -self.forward_return_bps - self.estimated_cost_bps
        return None


@dataclass(slots=True)
class DecisionMetrics:
    n: int = 0
    mean_bps: float | None = None
    median_bps: float | None = None
    win_rate: float | None = None
    payoff_ratio: float | None = None
    expectancy_bps: float | None = None


@dataclass(slots=True)
class EdgeValidationReport:
    total_observations: int
    enter: DecisionMetrics
    veto_count: int
    wait_count: int
    veto_loss_avoidance_rate: float | None
    veto_mean_avoided_loss_bps: float | None
    false_veto_rate: float | None
    false_veto_mean_opportunity_bps: float | None
    wait_mean_abs_move_bps: float | None
    max_drawdown_bps: float | None
    profit_factor: float | None
    score_return_correlation: float | None
    confidence_calibration_error: float | None
    regime_breakdown: dict[str, DecisionMetrics] = field(default_factory=dict)


def _median(values: list[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    mid = len(ordered) // 2
    return ordered[mid] if len(ordered) % 2 else (ordered[mid - 1] + ordered[mid]) / 2.0


def _metrics(values: list[float]) -> DecisionMetrics:
    if not values:
        return DecisionMetrics()
    wins = [x for x in values if x > 0]
    losses = [x for x in values if x < 0]
    win_rate = len(wins) / len(values)
    avg_win = mean(wins) if wins else 0.0
    avg_loss = abs(mean(losses)) if losses else 0.0
    payoff = avg_win / avg_loss if avg_loss > 0 else None
    expectancy = win_rate * avg_win - (1.0 - win_rate) * avg_loss
    return DecisionMetrics(
        n=len(values), mean_bps=round(mean(values), 4),
        median_bps=round(_median(values) or 0.0, 4), win_rate=round(win_rate, 4),
        payoff_ratio=None if payoff is None else round(payoff, 4),
        expectancy_bps=round(expectancy, 4),
    )


def _max_drawdown(values: list[float]) -> float | None:
    if not values:
        return None
    equity = peak = max_dd = 0.0
    for value in values:
        equity += value
        peak = max(peak, equity)
        max_dd = max(max_dd, peak - equity)
    return round(max_dd, 4)


def _pearson(xs: list[float], ys: list[float]) -> float | None:
    if len(xs) < 2 or len(xs) != len(ys):
        return None
    mx, my = mean(xs), mean(ys)
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    dx = sqrt(sum((x - mx) ** 2 for x in xs))
    dy = sqrt(sum((y - my) ** 2 for y in ys))
    return None if dx == 0 or dy == 0 else round(num / (dx * dy), 4)


def _calibration_error(rows: list[ReplayObservation]) -> float | None:
    entered = [r for r in rows if r.directional_return_bps is not None]
    if not entered:
        return None
    buckets: dict[int, list[ReplayObservation]] = {}
    for row in entered:
        buckets.setdefault(min(9, max(0, int(row.confidence * 10))), []).append(row)
    weighted = 0.0
    for bucket in buckets.values():
        actual = sum(1 for r in bucket if (r.directional_return_bps or 0.0) > 0) / len(bucket)
        predicted = mean(r.confidence for r in bucket)
        weighted += abs(actual - predicted) * len(bucket)
    return round(weighted / len(entered), 4)


def validate_edge(observations: Iterable[ReplayObservation]) -> EdgeValidationReport:
    """Quantify whether admission decisions add directional value after estimated costs."""
    rows = list(observations)
    entered_rows = [r for r in rows if r.directional_return_bps is not None]
    entered = [r.directional_return_bps for r in entered_rows if r.directional_return_bps is not None]
    veto = [r for r in rows if r.decision == "VETO"]
    wait = [r for r in rows if r.decision == "WAIT"]
    # An unsigned price move cannot tell whether a vetoed long/short was right.
    veto_returns = [r.counterfactual_return_bps for r in veto if r.counterfactual_return_bps is not None]
    veto_losses = [abs(value) for value in veto_returns if value < 0]
    veto_winners = [value for value in veto_returns if value > 0]
    gross_profit = sum(x for x in entered if x > 0)
    gross_loss = abs(sum(x for x in entered if x < 0))
    regimes = {
        regime: _metrics([r.directional_return_bps for r in entered_rows if r.regime == regime and r.directional_return_bps is not None])
        for regime in sorted({r.regime for r in entered_rows})
    }
    return EdgeValidationReport(
        total_observations=len(rows), enter=_metrics(entered), veto_count=len(veto), wait_count=len(wait),
        veto_loss_avoidance_rate=round(len(veto_losses) / len(veto_returns), 4) if veto_returns else None,
        veto_mean_avoided_loss_bps=round(mean(veto_losses), 4) if veto_losses else None,
        false_veto_rate=round(len(veto_winners) / len(veto_returns), 4) if veto_returns else None,
        false_veto_mean_opportunity_bps=round(mean(veto_winners), 4) if veto_winners else None,
        wait_mean_abs_move_bps=round(mean(abs(r.forward_return_bps) for r in wait), 4) if wait else None,
        max_drawdown_bps=_max_drawdown(entered),
        profit_factor=round(gross_profit / gross_loss, 4) if gross_loss > 0 else None,
        score_return_correlation=_pearson([r.score for r in entered_rows], entered),
        confidence_calibration_error=_calibration_error(rows), regime_breakdown=regimes,
    )
