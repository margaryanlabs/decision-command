from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal

RobustnessDecision = Literal["PASS", "WATCH", "BLOCK"]


@dataclass(frozen=True)
class StratumEpisode:
    stratum: tuple[str, str, str, str, str]
    return_bps: Decimal


@dataclass(frozen=True)
class LeaveOneOutAssessment:
    decision: RobustnessDecision
    total_n: int
    stratum_count: int
    overall_mean_bps: Decimal
    worst_excluded_mean_bps: Decimal
    worst_excluded_stratum: tuple[str, str, str, str, str] | None
    fragile_strata: tuple[tuple[str, str, str, str, str], ...]
    reason: str


def assess_leave_one_stratum_out(
    episodes: Iterable[StratumEpisode],
    *,
    min_total: int = 100,
    min_strata: int = 3,
    min_positive_buffer_bps: Decimal = Decimal("0.25"),
) -> LeaveOneOutAssessment:
    rows = list(episodes)
    if len(rows) < min_total:
        return LeaveOneOutAssessment("WATCH", len(rows), 0, Decimal("0"), Decimal("0"), None, tuple(), "insufficient total sample for robustness validation")

    strata = sorted({r.stratum for r in rows})
    overall = sum((r.return_bps for r in rows), Decimal("0")) / Decimal(len(rows))
    if len(strata) < min_strata:
        return LeaveOneOutAssessment("WATCH", len(rows), len(strata), overall, overall, None, tuple(), "too few independent market strata")

    fragile: list[tuple[str, str, str, str, str]] = []
    worst_mean: Decimal | None = None
    worst_stratum = None

    for stratum in strata:
        kept = [r.return_bps for r in rows if r.stratum != stratum]
        if not kept:
            continue
        mean = sum(kept, Decimal("0")) / Decimal(len(kept))
        if worst_mean is None or mean < worst_mean:
            worst_mean = mean
            worst_stratum = stratum
        if mean <= 0:
            fragile.append(stratum)

    worst = worst_mean if worst_mean is not None else overall
    if fragile:
        return LeaveOneOutAssessment("BLOCK", len(rows), len(strata), overall, worst, worst_stratum, tuple(fragile), "policy edge becomes non-positive after excluding at least one market stratum")
    if worst < min_positive_buffer_bps:
        return LeaveOneOutAssessment("WATCH", len(rows), len(strata), overall, worst, worst_stratum, tuple(), "policy remains positive but robustness buffer is too small")
    return LeaveOneOutAssessment("PASS", len(rows), len(strata), overall, worst, worst_stratum, tuple(), "policy remains positive across leave-one-stratum-out checks")
