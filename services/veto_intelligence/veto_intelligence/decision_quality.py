from __future__ import annotations

from dataclasses import dataclass
from statistics import mean


DECISION_QUALITY_VERSION = "decision-quality-v3"


@dataclass(slots=True, frozen=True)
class DecisionQualityInputs:
    n_closed_loop: int
    calibration_error: float | None
    mean_coverage: float | None
    mean_realized_net_edge_bps: float | None
    positive_net_edge_rate: float | None
    false_veto_rate: float | None
    avoided_loss_rate: float | None
    execution_prediction_error_bps: float | None
    regime_positive_rate: float | None
    regime_count: int


@dataclass(slots=True, frozen=True)
class DecisionQualityScore:
    sample_status: str
    overall_score: float | None
    calibration_score: float | None
    coverage_score: float | None
    net_edge_score: float | None
    veto_quality_score: float | None
    execution_score: float | None
    regime_robustness_score: float | None
    weaknesses: tuple[str, ...]
    version: str = DECISION_QUALITY_VERSION


def _clamp(value: float) -> float:
    return max(0.0, min(100.0, value))


def score_decision_quality(
    row: DecisionQualityInputs,
    *,
    minimum_closed_loop: int = 100,
    minimum_regimes: int = 2,
) -> DecisionQualityScore:
    calibration = None if row.calibration_error is None else _clamp(100.0 * (1.0 - min(1.0, row.calibration_error / 0.20)))
    coverage = None if row.mean_coverage is None else _clamp(100.0 * row.mean_coverage)
    if row.mean_realized_net_edge_bps is None or row.positive_net_edge_rate is None:
        net_edge = None
    else:
        edge_component = _clamp(50.0 + row.mean_realized_net_edge_bps * 1.5)
        hit_component = _clamp(100.0 * row.positive_net_edge_rate)
        net_edge = 0.55 * edge_component + 0.45 * hit_component

    if row.false_veto_rate is None or row.avoided_loss_rate is None:
        veto_quality = None
    else:
        false_penalty = _clamp(100.0 * (1.0 - row.false_veto_rate))
        avoided = _clamp(100.0 * row.avoided_loss_rate)
        veto_quality = 0.60 * avoided + 0.40 * false_penalty

    execution = None if row.execution_prediction_error_bps is None else _clamp(100.0 - abs(row.execution_prediction_error_bps) * 5.0)
    regime = None if row.regime_positive_rate is None else _clamp(100.0 * row.regime_positive_rate)

    components = {
        "calibration": calibration,
        "coverage": coverage,
        "net_edge": net_edge,
        "veto_quality": veto_quality,
        "execution": execution,
        "regime": regime,
    }
    weaknesses = tuple(sorted(name for name, value in components.items() if value is not None and value < 60.0))

    enough_sample = row.n_closed_loop >= minimum_closed_loop and row.regime_count >= minimum_regimes
    required_present = all(components[k] is not None for k in ("coverage", "net_edge", "execution", "regime"))
    if not enough_sample or not required_present:
        return DecisionQualityScore(
            "INSUFFICIENT",
            None,
            calibration,
            coverage,
            net_edge,
            veto_quality,
            execution,
            regime,
            weaknesses,
        )

    weighted: list[tuple[float, float]] = [
        (coverage or 0.0, 0.15),
        (net_edge or 0.0, 0.30),
        (execution or 0.0, 0.15),
        (regime or 0.0, 0.20),
    ]
    if calibration is not None:
        weighted.append((calibration, 0.10))
    if veto_quality is not None:
        weighted.append((veto_quality, 0.10))
    total_weight = sum(weight for _, weight in weighted)
    overall = sum(value * weight for value, weight in weighted) / total_weight
    # A catastrophic component cannot be hidden by averaging.
    hard_cap = min((value for value, _ in weighted), default=100.0) + 35.0
    overall = min(overall, hard_cap)
    return DecisionQualityScore(
        "OBSERVED",
        round(_clamp(overall), 2),
        None if calibration is None else round(calibration, 2),
        None if coverage is None else round(coverage, 2),
        None if net_edge is None else round(net_edge, 2),
        None if veto_quality is None else round(veto_quality, 2),
        None if execution is None else round(execution, 2),
        None if regime is None else round(regime, 2),
        weaknesses,
    )
