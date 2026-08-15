from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

TemporalDecision = Literal["PASS", "WATCH", "BLOCK"]


@dataclass(frozen=True)
class TemporalEpisode:
    period_key: str
    return_bps: Decimal


@dataclass(frozen=True)
class TemporalRobustnessAssessment:
    decision: TemporalDecision
    sample_size: int
    period_count: int
    overall_mean_bps: Decimal
    worst_excluded_mean_bps: Decimal
    fragile_periods: tuple[str, ...]
    reason: str


def assess_temporal_robustness(
    episodes: Sequence[TemporalEpisode],
    *,
    min_sample: int = 100,
    min_periods: int = 4,
    min_remaining_per_fold: int = 50,
    watch_floor_bps: Decimal = Decimal("0.50"),
) -> TemporalRobustnessAssessment:
    if len(episodes) < min_sample:
        return TemporalRobustnessAssessment("WATCH", len(episodes), 0, Decimal("0"), Decimal("0"), tuple(), "insufficient observations for temporal robustness")

    periods = sorted({e.period_key for e in episodes})
    if len(periods) < min_periods:
        overall = sum((e.return_bps for e in episodes), Decimal("0")) / Decimal(len(episodes))
        return TemporalRobustnessAssessment("WATCH", len(episodes), len(periods), overall, overall, tuple(), "insufficient independent time periods")

    overall = sum((e.return_bps for e in episodes), Decimal("0")) / Decimal(len(episodes))
    excluded_means: list[tuple[str, Decimal]] = []
    for period in periods:
        remaining = [e.return_bps for e in episodes if e.period_key != period]
        if len(remaining) < min_remaining_per_fold:
            continue
        mean = sum(remaining, Decimal("0")) / Decimal(len(remaining))
        excluded_means.append((period, mean))

    if len(excluded_means) < min_periods:
        return TemporalRobustnessAssessment("WATCH", len(episodes), len(periods), overall, overall, tuple(), "too few valid leave-one-period-out folds")

    worst = min(mean for _, mean in excluded_means)
    fragile = tuple(period for period, mean in excluded_means if mean <= watch_floor_bps)

    if worst <= 0:
        return TemporalRobustnessAssessment("BLOCK", len(episodes), len(periods), overall, worst, fragile, "edge collapses when at least one time period is removed")
    if worst < watch_floor_bps:
        return TemporalRobustnessAssessment("WATCH", len(episodes), len(periods), overall, worst, fragile, "edge survives period exclusion but with insufficient margin")
    return TemporalRobustnessAssessment("PASS", len(episodes), len(periods), overall, worst, fragile, "edge remains positive across leave-one-period-out folds")
