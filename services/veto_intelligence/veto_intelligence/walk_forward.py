from __future__ import annotations

from dataclasses import dataclass, field
from statistics import mean
from typing import Iterable, Literal

from .edge_validation import EdgeValidationReport, ReplayObservation, validate_edge

Qualification = Literal["PROVEN", "WATCH", "DISQUALIFIED"]


@dataclass(slots=True, frozen=True)
class WalkForwardPolicy:
    window_size: int = 120
    step_size: int = 40
    min_windows: int = 3
    min_expectancy_bps: float = 1.5
    min_profit_factor: float = 1.10
    max_drawdown_bps: float = 180.0
    max_calibration_error: float = 0.18
    max_false_veto_rate: float = 0.55
    min_enter_observations: int = 60
    min_enter_per_window: int = 10
    min_regime_samples: int = 20
    max_weak_regime_share: float = 0.34


@dataclass(slots=True)
class WindowResult:
    start: int
    end: int
    report: EdgeValidationReport
    passed: bool
    reasons: list[str] = field(default_factory=list)


@dataclass(slots=True)
class WalkForwardQualification:
    verdict: Qualification
    windows: list[WindowResult]
    pass_rate: float
    stable_regimes: int
    weak_regimes: list[str]
    reasons: list[str]


def _window_passes(report: EdgeValidationReport, policy: WalkForwardPolicy) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    if report.enter.n < policy.min_enter_per_window:
        reasons.append("INSUFFICIENT_ENTER_SAMPLE")
        return False, reasons
    expectancy = report.enter.expectancy_bps
    if expectancy is None or expectancy < policy.min_expectancy_bps:
        reasons.append("EXPECTANCY_BELOW_BOUNDARY")
    if report.profit_factor is None or report.profit_factor < policy.min_profit_factor:
        reasons.append("PROFIT_FACTOR_BELOW_BOUNDARY")
    if report.max_drawdown_bps is None or report.max_drawdown_bps > policy.max_drawdown_bps:
        reasons.append("DRAWDOWN_OUTSIDE_BOUNDARY")
    if report.confidence_calibration_error is None or report.confidence_calibration_error > policy.max_calibration_error:
        reasons.append("CALIBRATION_OUTSIDE_BOUNDARY")
    if report.false_veto_rate is not None and report.false_veto_rate > policy.max_false_veto_rate:
        reasons.append("FALSE_VETO_RATE_TOO_HIGH")
    return not reasons, reasons


def _regime_health(rows: list[ReplayObservation], policy: WalkForwardPolicy) -> tuple[int, list[str]]:
    by_regime: dict[str, list[ReplayObservation]] = {}
    for row in rows:
        by_regime.setdefault(row.regime, []).append(row)
    stable = 0
    weak: list[str] = []
    for regime, bucket in sorted(by_regime.items()):
        if regime == "UNKNOWN" or len(bucket) < policy.min_regime_samples:
            continue
        report = validate_edge(bucket)
        expectancy = report.enter.expectancy_bps
        if expectancy is not None and expectancy > 0 and report.max_drawdown_bps is not None and report.max_drawdown_bps <= policy.max_drawdown_bps:
            stable += 1
        else:
            weak.append(regime)
    return stable, weak


def qualify_walk_forward(
    observations: Iterable[ReplayObservation],
    policy: WalkForwardPolicy | None = None,
) -> WalkForwardQualification:
    p = policy or WalkForwardPolicy()
    rows = list(observations)
    windows: list[WindowResult] = []
    if p.window_size <= 0 or p.step_size <= 0:
        raise ValueError("window_size and step_size must be positive")
    for start in range(0, max(0, len(rows) - p.window_size + 1), p.step_size):
        end = start + p.window_size
        report = validate_edge(rows[start:end])
        passed, reasons = _window_passes(report, p)
        windows.append(WindowResult(start=start, end=end, report=report, passed=passed, reasons=reasons))

    stable_regimes, weak_regimes = _regime_health(rows, p)
    reasons: list[str] = []
    if len(windows) < p.min_windows:
        reasons.append("INSUFFICIENT_WALK_FORWARD_WINDOWS")
        return WalkForwardQualification("WATCH", windows, 0.0, stable_regimes, weak_regimes, reasons)

    enter_observations = sum(1 for row in rows if row.decision in {"ENTER_LONG", "ENTER_SHORT"})
    if enter_observations < p.min_enter_observations:
        reasons.append("INSUFFICIENT_ENTER_SAMPLE")
        return WalkForwardQualification("WATCH", windows, 0.0, stable_regimes, weak_regimes, reasons)

    pass_rate = sum(1 for w in windows if w.passed) / len(windows)
    weak_share = len(weak_regimes) / max(1, stable_regimes + len(weak_regimes))
    avg_expectancy = mean([w.report.enter.expectancy_bps or 0.0 for w in windows])

    if pass_rate < 0.5 or avg_expectancy <= 0 or weak_share > 0.5:
        verdict: Qualification = "DISQUALIFIED"
        if pass_rate < 0.5:
            reasons.append("MAJORITY_OF_WINDOWS_FAILED")
        if avg_expectancy <= 0:
            reasons.append("NON_POSITIVE_OOS_EXPECTANCY")
        if weak_share > 0.5:
            reasons.append("REGIME_INSTABILITY")
    elif pass_rate >= 0.75 and avg_expectancy >= p.min_expectancy_bps and weak_share <= p.max_weak_regime_share:
        verdict = "PROVEN"
    else:
        verdict = "WATCH"
        reasons.append("EDGE_NOT_YET_STABLE_ENOUGH")

    return WalkForwardQualification(
        verdict=verdict,
        windows=windows,
        pass_rate=round(pass_rate, 4),
        stable_regimes=stable_regimes,
        weak_regimes=weak_regimes,
        reasons=reasons,
    )
