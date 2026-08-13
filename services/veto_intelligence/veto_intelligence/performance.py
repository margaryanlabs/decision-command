from __future__ import annotations

from dataclasses import dataclass
from math import sqrt
from statistics import median
from typing import Iterable


PERFORMANCE_METHODOLOGY_VERSION = "decision-performance-v1"


@dataclass(slots=True, frozen=True)
class PerformanceRow:
    decision_id: str
    asset: str
    strategy: str | None
    regime: str
    decision: str
    confidence: float
    signed_return_bps: float
    mfe_bps: float
    mae_bps: float
    counterfactual_class: str
    human_override: bool


@dataclass(slots=True, frozen=True)
class PerformanceSummary:
    available: bool
    sample_size: int
    approval_sample: int
    rejection_sample: int
    mean_approval_return_bps: float | None
    mean_rejected_trade_return_bps: float | None
    false_veto_rate: float | None
    bad_trade_avoidance_rate: float | None
    median_mfe_bps: float | None
    median_mae_bps: float | None
    override_mean_return_bps: float | None
    uncertainty: dict[str, float]
    caveat: str
    methodology_version: str = PERFORMANCE_METHODOLOGY_VERSION


def _mean(values: list[float]) -> float | None:
    return None if not values else sum(values) / len(values)


def _wilson(successes: int, total: int, z: float = 1.96) -> tuple[float, float] | None:
    if total <= 0:
        return None
    p = successes / total
    denominator = 1 + z * z / total
    center = (p + z * z / (2 * total)) / denominator
    margin = z * sqrt(p * (1-p) / total + z*z / (4*total*total)) / denominator
    return max(0.0, center-margin), min(1.0, center+margin)


def summarize_performance(
    rows: Iterable[PerformanceRow], *, minimum_sample: int = 30
) -> PerformanceSummary:
    data = list(rows)
    approvals = [row for row in data if row.decision in {"ENTER", "REDUCE", "EXIT"}]
    rejections = [row for row in data if row.decision in {"WAIT", "VETO"}]
    false_vetoes = sum(row.counterfactual_class == "FALSE_VETO" for row in rejections)
    true_vetoes = sum(row.counterfactual_class == "TRUE_VETO" for row in rejections)
    interval = _wilson(false_vetoes, len(rejections))
    overrides = [row.signed_return_bps for row in data if row.human_override]
    supported = len(data) >= minimum_sample
    return PerformanceSummary(
        supported,
        len(data),
        len(approvals),
        len(rejections),
        None if not supported else _mean([row.signed_return_bps for row in approvals]),
        None if not supported else _mean([row.signed_return_bps for row in rejections]),
        None if not supported or not rejections else false_vetoes / len(rejections),
        None if not supported or not rejections else true_vetoes / len(rejections),
        None if not supported else median(row.mfe_bps for row in data),
        None if not supported else median(row.mae_bps for row in data),
        None if not supported else _mean(overrides),
        {} if interval is None else {"false_veto_wilson_low": interval[0], "false_veto_wilson_high": interval[1]},
        "Descriptive association only; this summary is not causal proof of alpha.",
    )
