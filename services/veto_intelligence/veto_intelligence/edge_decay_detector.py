from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from statistics import mean
from typing import Literal, Sequence

DecayState = Literal["STABLE", "WATCH", "DECAYED"]


@dataclass(frozen=True)
class EdgeObservation:
    net_return_bps: Decimal
    win: bool
    confidence: Decimal | None = None


@dataclass(frozen=True)
class EdgeDecayAssessment:
    state: DecayState
    baseline_n: int
    recent_n: int
    baseline_mean_bps: Decimal
    recent_mean_bps: Decimal
    baseline_win_rate: Decimal
    recent_win_rate: Decimal
    edge_retention: Decimal
    hit_rate_drop: Decimal
    calibration_shift: Decimal | None
    reason: str


def _avg(values: Sequence[Decimal]) -> Decimal:
    return sum(values, Decimal("0")) / Decimal(len(values)) if values else Decimal("0")


def _win_rate(obs: Sequence[EdgeObservation]) -> Decimal:
    return Decimal(sum(1 for x in obs if x.win)) / Decimal(len(obs)) if obs else Decimal("0")


def _calibration_error(obs: Sequence[EdgeObservation]) -> Decimal | None:
    pairs = [(x.confidence, Decimal("1") if x.win else Decimal("0")) for x in obs if x.confidence is not None]
    if not pairs:
        return None
    return _avg([abs(c - y) for c, y in pairs])


def assess_edge_decay(
    observations: Sequence[EdgeObservation],
    *,
    baseline_n: int = 200,
    recent_n: int = 50,
    min_recent_n: int = 30,
    watch_retention: Decimal = Decimal("0.50"),
    decay_retention: Decimal = Decimal("0.15"),
    watch_hit_drop: Decimal = Decimal("0.08"),
    decay_hit_drop: Decimal = Decimal("0.15"),
    calibration_shift_watch: Decimal = Decimal("0.10"),
    calibration_shift_decay: Decimal = Decimal("0.20"),
) -> EdgeDecayAssessment:
    """Detect concept drift in signal->outcome relation, independent of context OOD.

    Observations must be chronological. The detector compares an older baseline window
    with the most recent outcomes and only downgrades risk; it never promotes a policy.
    """
    if len(observations) < min_recent_n + min(60, baseline_n):
        return EdgeDecayAssessment("WATCH", 0, len(observations), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), None, "insufficient concept-drift evidence")

    recent = list(observations[-recent_n:])
    baseline_pool = list(observations[:-recent_n])
    baseline = baseline_pool[-baseline_n:]
    if len(recent) < min_recent_n or len(baseline) < min(60, baseline_n):
        return EdgeDecayAssessment("WATCH", len(baseline), len(recent), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), None, "insufficient separated baseline/recent windows")

    baseline_mean = _avg([x.net_return_bps for x in baseline])
    recent_mean = _avg([x.net_return_bps for x in recent])
    baseline_wr = _win_rate(baseline)
    recent_wr = _win_rate(recent)
    hit_drop = max(Decimal("0"), baseline_wr - recent_wr)
    retention = Decimal("0") if baseline_mean <= 0 else recent_mean / baseline_mean

    base_cal = _calibration_error(baseline)
    recent_cal = _calibration_error(recent)
    cal_shift = None
    if base_cal is not None and recent_cal is not None:
        cal_shift = recent_cal - base_cal

    severe = recent_mean <= 0 or retention <= decay_retention or hit_drop >= decay_hit_drop or (cal_shift is not None and cal_shift >= calibration_shift_decay)
    if severe:
        return EdgeDecayAssessment("DECAYED", len(baseline), len(recent), baseline_mean, recent_mean, baseline_wr, recent_wr, retention, hit_drop, cal_shift, "recent signal-to-outcome relationship materially decayed")

    watch = retention <= watch_retention or hit_drop >= watch_hit_drop or (cal_shift is not None and cal_shift >= calibration_shift_watch)
    if watch:
        return EdgeDecayAssessment("WATCH", len(baseline), len(recent), baseline_mean, recent_mean, baseline_wr, recent_wr, retention, hit_drop, cal_shift, "edge retention, hit-rate or calibration weakened")

    return EdgeDecayAssessment("STABLE", len(baseline), len(recent), baseline_mean, recent_mean, baseline_wr, recent_wr, retention, hit_drop, cal_shift, "recent outcomes remain consistent with baseline edge")
