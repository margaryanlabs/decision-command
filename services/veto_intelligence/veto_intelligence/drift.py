from __future__ import annotations

from dataclasses import dataclass
import math


@dataclass(slots=True)
class DriftMetric:
    feature: str
    baseline_mean: float
    recent_mean: float
    baseline_std: float
    standardized_shift: float
    status: str


@dataclass(slots=True)
class DriftSnapshot:
    status: str
    score: float
    metrics: list[DriftMetric]
    reasons: list[str]


def _mean(values: list[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def _std(values: list[float], mean: float) -> float:
    if len(values) < 2:
        return 0.0
    return math.sqrt(sum((v - mean) ** 2 for v in values) / (len(values) - 1))


def compare_feature_windows(feature: str, baseline: list[float], recent: list[float]) -> DriftMetric:
    bm = _mean(baseline)
    rm = _mean(recent)
    bs = _std(baseline, bm)
    shift = 0.0 if bs < 1e-9 else abs(rm - bm) / bs
    status = "SEVERE" if shift >= 2.5 else "ELEVATED" if shift >= 1.5 else "STABLE"
    return DriftMetric(feature, bm, rm, bs, shift, status)


def detect_drift(windows: dict[str, tuple[list[float], list[float]]]) -> DriftSnapshot:
    metrics = [compare_feature_windows(name, baseline, recent) for name, (baseline, recent) in windows.items() if baseline and recent]
    if not metrics:
        return DriftSnapshot("INSUFFICIENT", 0.0, [], ["No feature windows available for drift comparison."])
    severe = [m for m in metrics if m.status == "SEVERE"]
    elevated = [m for m in metrics if m.status == "ELEVATED"]
    score = min(100.0, sum(min(m.standardized_shift, 4.0) for m in metrics) / max(len(metrics), 1) / 4.0 * 100.0)
    if len(severe) >= 2 or score >= 55:
        status = "REGIME_DRIFT"
    elif severe or len(elevated) >= 2 or score >= 30:
        status = "WATCH"
    else:
        status = "STABLE"
    reasons = [f"{m.feature}: {m.standardized_shift:.2f}σ mean shift ({m.status})." for m in sorted(metrics, key=lambda x: x.standardized_shift, reverse=True)[:5]]
    return DriftSnapshot(status, score, metrics, reasons)
