from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Iterable, Sequence


class EventStudyState(str, Enum):
    PASS = "PASS"
    WATCH = "WATCH"
    FAIL = "FAIL"
    INSUFFICIENT = "INSUFFICIENT"
    CONTAMINATED = "CONTAMINATED"


@dataclass(frozen=True)
class EventStudyPoint:
    event_time: int
    incremental_edge_bps: float
    paired_windows: int
    provenance_hash: str


@dataclass(frozen=True)
class EventStudyAssessment:
    state: EventStudyState
    max_pre_effect_bps: float
    post_effect_bps: float
    placebo_share: float
    usable_points: int
    reason: str


def assess_event_study_placebo(
    points: Sequence[EventStudyPoint],
    *,
    min_pre_points: int = 2,
    min_post_points: int = 1,
    min_windows_per_point: int = 3,
    max_placebo_bps: float = 0.35,
    watch_placebo_bps: float = 0.20,
) -> EventStudyAssessment:
    """Fail-closed placebo/event-study guard for canary causal attribution.

    Negative event_time values are pre-rollout placebo periods. Positive values are
    post-rollout periods. event_time == 0 is ignored to avoid deployment-boundary leakage.
    """
    if not points:
        return EventStudyAssessment(EventStudyState.INSUFFICIENT, 0.0, 0.0, 0.0, 0, "no event-study observations")

    seen_times: set[int] = set()
    seen_provenance: set[str] = set()
    pre: list[EventStudyPoint] = []
    post: list[EventStudyPoint] = []

    for point in points:
        if not point.provenance_hash:
            return EventStudyAssessment(EventStudyState.CONTAMINATED, 0.0, 0.0, 0.0, 0, "missing provenance")
        if point.event_time in seen_times:
            return EventStudyAssessment(EventStudyState.CONTAMINATED, 0.0, 0.0, 0.0, 0, "duplicate event_time")
        if point.provenance_hash in seen_provenance:
            return EventStudyAssessment(EventStudyState.CONTAMINATED, 0.0, 0.0, 0.0, 0, "reused provenance snapshot")
        seen_times.add(point.event_time)
        seen_provenance.add(point.provenance_hash)
        if point.paired_windows < min_windows_per_point:
            continue
        if point.event_time < 0:
            pre.append(point)
        elif point.event_time > 0:
            post.append(point)

    if len(pre) < min_pre_points or len(post) < min_post_points:
        return EventStudyAssessment(
            EventStudyState.INSUFFICIENT,
            max((abs(p.incremental_edge_bps) for p in pre), default=0.0),
            sum((p.incremental_edge_bps for p in post), 0.0) / len(post) if post else 0.0,
            0.0,
            len(pre) + len(post),
            "insufficient independent pre/post event-study points",
        )

    max_pre = max(abs(p.incremental_edge_bps) for p in pre)
    post_effect = sum(p.incremental_edge_bps for p in post) / len(post)
    placebo_share = max_pre / max(abs(post_effect), 1e-9)

    if max_pre >= max_placebo_bps or placebo_share >= 0.75:
        return EventStudyAssessment(EventStudyState.FAIL, max_pre, post_effect, placebo_share, len(pre) + len(post), "material placebo effect exists before rollout")
    if max_pre >= watch_placebo_bps or placebo_share >= 0.40:
        return EventStudyAssessment(EventStudyState.WATCH, max_pre, post_effect, placebo_share, len(pre) + len(post), "pre-rollout placebo effect is non-trivial")
    return EventStudyAssessment(EventStudyState.PASS, max_pre, post_effect, placebo_share, len(pre) + len(post), "no material pre-rollout placebo effect")


def event_study_allows_advance(state: EventStudyState) -> bool:
    return state is EventStudyState.PASS
