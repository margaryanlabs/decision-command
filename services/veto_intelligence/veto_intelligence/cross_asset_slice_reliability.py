from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_residual_distribution import ResidualMoveDistribution

SliceReliabilityState = Literal["STABLE", "WATCH", "DECAYED", "INSUFFICIENT"]


@dataclass(frozen=True)
class SliceReliabilityAssessment:
    state: SliceReliabilityState
    p50_retention: Decimal
    continuation_delta: Decimal
    reversal_delta: Decimal
    confidence_retention: Decimal
    size_multiplier: Decimal
    reason: str


def assess_slice_reliability(
    baseline: ResidualMoveDistribution,
    recent: ResidualMoveDistribution,
    *,
    min_baseline_samples: int = 40,
    min_recent_samples: int = 12,
    watch_p50_retention: Decimal = Decimal("0.65"),
    decay_p50_retention: Decimal = Decimal("0.35"),
    watch_continuation_drop: Decimal = Decimal("0.12"),
    decay_continuation_drop: Decimal = Decimal("0.25"),
    watch_reversal_rise: Decimal = Decimal("0.10"),
    decay_reversal_rise: Decimal = Decimal("0.22"),
) -> SliceReliabilityAssessment:
    """Detect whether a previously trusted conditional residual slice is losing edge."""
    if baseline.sample_size < min_baseline_samples or recent.sample_size < min_recent_samples:
        return SliceReliabilityAssessment(
            "INSUFFICIENT", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"),
            "baseline/recent conditional slice history is insufficient for reliability assessment",
        )

    if baseline.p50_bps > 0:
        p50_retention = max(Decimal("-1"), min(Decimal("2"), recent.p50_bps / baseline.p50_bps))
    else:
        p50_retention = Decimal("0")
    continuation_delta = recent.continuation_probability - baseline.continuation_probability
    reversal_delta = recent.reversal_probability - baseline.reversal_probability
    confidence_retention = (
        recent.confidence / baseline.confidence if baseline.confidence > 0 else Decimal("0")
    )

    decayed = (
        recent.p50_bps <= 0
        or p50_retention <= decay_p50_retention
        or continuation_delta <= -decay_continuation_drop
        or reversal_delta >= decay_reversal_rise
    )
    if decayed:
        return SliceReliabilityAssessment(
            "DECAYED", p50_retention, continuation_delta, reversal_delta, confidence_retention, Decimal("0"),
            "recent conditional residual behavior materially diverged from the trusted baseline",
        )

    watch = (
        p50_retention < watch_p50_retention
        or continuation_delta <= -watch_continuation_drop
        or reversal_delta >= watch_reversal_rise
        or confidence_retention < Decimal("0.70")
    )
    if watch:
        return SliceReliabilityAssessment(
            "WATCH", p50_retention, continuation_delta, reversal_delta, confidence_retention, Decimal("0.25"),
            "conditional slice reliability is weakening; SHADOW exploration only",
        )

    return SliceReliabilityAssessment(
        "STABLE", p50_retention, continuation_delta, reversal_delta, confidence_retention, Decimal("1"),
        "recent conditional slice statistics remain consistent with the trusted baseline",
    )
