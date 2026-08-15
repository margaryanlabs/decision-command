from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ResidualState = Literal["ROBUST", "THIN", "ADVERSE", "INSUFFICIENT"]


@dataclass(frozen=True)
class ResidualMoveSample:
    residual_move_bps: Decimal
    continued: bool
    reversed: bool


@dataclass(frozen=True)
class ResidualMoveDistribution:
    source_asset: str
    target_asset: str
    sample_size: int
    p10_bps: Decimal
    p50_bps: Decimal
    p90_bps: Decimal
    mean_bps: Decimal
    continuation_probability: Decimal
    reversal_probability: Decimal
    expected_downside_bps: Decimal
    confidence: Decimal


@dataclass(frozen=True)
class ResidualEdgeAssessment:
    state: ResidualState
    gross_residual_p50_bps: Decimal
    conservative_residual_p10_bps: Decimal
    execution_cost_bps: Decimal
    net_p50_bps: Decimal
    net_p10_bps: Decimal
    continuation_probability: Decimal
    reversal_probability: Decimal
    size_multiplier: Decimal
    reason: str


def _quantile(values: Sequence[Decimal], q: Decimal) -> Decimal:
    if not values:
        return Decimal("0")
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    pos = q * Decimal(len(ordered) - 1)
    lo = int(pos)
    hi = min(lo + 1, len(ordered) - 1)
    frac = pos - Decimal(lo)
    return ordered[lo] * (Decimal("1") - frac) + ordered[hi] * frac


def fit_residual_move_distribution(
    source_asset: str,
    target_asset: str,
    samples: Sequence[ResidualMoveSample],
    *,
    min_samples: int = 20,
) -> ResidualMoveDistribution:
    """Fit a conservative empirical residual-move distribution from SHADOW/PAPER outcomes.

    This deliberately uses transparent empirical quantiles instead of assuming Gaussian
    residuals. Negative tails therefore remain visible during shock/event regimes.
    """
    n = len(samples)
    if n == 0:
        return ResidualMoveDistribution(source_asset, target_asset, 0, *(Decimal("0") for _ in range(8)))

    values = [s.residual_move_bps for s in samples]
    mean = sum(values, Decimal("0")) / Decimal(n)
    continuation = Decimal(sum(1 for s in samples if s.continued)) / Decimal(n)
    reversal = Decimal(sum(1 for s in samples if s.reversed)) / Decimal(n)
    downside = [abs(x) for x in values if x < 0]
    expected_downside = sum(downside, Decimal("0")) / Decimal(len(downside)) if downside else Decimal("0")

    sample_conf = min(Decimal("1"), Decimal(n) / Decimal(max(min_samples, 1)))
    tail_width = _quantile(values, Decimal("0.90")) - _quantile(values, Decimal("0.10"))
    scale = max(Decimal("1"), abs(mean) + Decimal("1"))
    stability = max(Decimal("0"), Decimal("1") - min(Decimal("1"), abs(tail_width) / (scale * Decimal("4"))))
    confidence = min(Decimal("1"), sample_conf * Decimal("0.7") + stability * Decimal("0.3"))

    return ResidualMoveDistribution(
        source_asset,
        target_asset,
        n,
        _quantile(values, Decimal("0.10")),
        _quantile(values, Decimal("0.50")),
        _quantile(values, Decimal("0.90")),
        mean,
        continuation,
        reversal,
        expected_downside,
        confidence,
    )


def assess_residual_edge(
    distribution: ResidualMoveDistribution,
    *,
    execution_cost_bps: Decimal,
    min_samples: int = 20,
    min_confidence: Decimal = Decimal("0.55"),
    min_continuation_probability: Decimal = Decimal("0.55"),
    max_reversal_probability: Decimal = Decimal("0.35"),
    min_net_p50_bps: Decimal = Decimal("1.0"),
) -> ResidualEdgeAssessment:
    """Gate residual propagation using median edge, left-tail survivability and reversal risk."""
    if distribution.sample_size < min_samples or distribution.confidence < min_confidence:
        return ResidualEdgeAssessment(
            "INSUFFICIENT", distribution.p50_bps, distribution.p10_bps, execution_cost_bps,
            distribution.p50_bps - execution_cost_bps, distribution.p10_bps - execution_cost_bps,
            distribution.continuation_probability, distribution.reversal_probability, Decimal("0"),
            "residual distribution lacks enough independent SHADOW evidence",
        )

    net_p50 = distribution.p50_bps - execution_cost_bps
    net_p10 = distribution.p10_bps - execution_cost_bps

    if (
        net_p50 <= 0
        or distribution.continuation_probability < Decimal("0.45")
        or distribution.reversal_probability > Decimal("0.50")
    ):
        return ResidualEdgeAssessment(
            "ADVERSE", distribution.p50_bps, distribution.p10_bps, execution_cost_bps,
            net_p50, net_p10, distribution.continuation_probability, distribution.reversal_probability,
            Decimal("0"), "residual edge does not survive cost or reversal risk",
        )

    if (
        net_p10 <= -distribution.expected_downside_bps
        or net_p50 < min_net_p50_bps
        or distribution.continuation_probability < min_continuation_probability
        or distribution.reversal_probability > max_reversal_probability
    ):
        return ResidualEdgeAssessment(
            "THIN", distribution.p50_bps, distribution.p10_bps, execution_cost_bps,
            net_p50, net_p10, distribution.continuation_probability, distribution.reversal_probability,
            Decimal("0.25"), "residual edge is positive but fragile after costs/tail/reversal checks",
        )

    # Size never grows above SHADOW base. Stronger p10 survivability and continuation only
    # determine how much of the existing allowance can be used.
    tail_factor = max(Decimal("0.25"), min(Decimal("1"), (net_p10 + distribution.expected_downside_bps + Decimal("1")) / (abs(net_p50) + Decimal("1"))))
    prob_factor = max(Decimal("0.25"), min(Decimal("1"), distribution.continuation_probability - distribution.reversal_probability + Decimal("0.25")))
    size = min(Decimal("1"), tail_factor, prob_factor)
    return ResidualEdgeAssessment(
        "ROBUST", distribution.p50_bps, distribution.p10_bps, execution_cost_bps,
        net_p50, net_p10, distribution.continuation_probability, distribution.reversal_probability,
        size, "residual distribution remains positive after execution cost and downside-tail checks",
    )
