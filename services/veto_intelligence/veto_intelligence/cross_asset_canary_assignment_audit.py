from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Iterable


class AssignmentState(str, Enum):
    VALID = "VALID"
    INSUFFICIENT = "INSUFFICIENT"
    CONTAMINATED = "CONTAMINATED"


@dataclass(frozen=True)
class AssignmentRecord:
    episode_id: str
    window_id: str
    assigned_cohort: str
    assignment_hash: str
    assigned_before_outcome: bool


@dataclass(frozen=True)
class AssignmentAudit:
    state: AssignmentState
    unique_windows: int
    reason: str


def audit_canary_assignment(
    records: Iterable[AssignmentRecord],
    *,
    min_windows: int = 6,
) -> AssignmentAudit:
    rows = list(records)
    if not rows:
        return AssignmentAudit(AssignmentState.INSUFFICIENT, 0, "no cohort assignment evidence")

    episode_ids = [r.episode_id for r in rows]
    if len(set(episode_ids)) != len(episode_ids):
        return AssignmentAudit(AssignmentState.CONTAMINATED, 0, "duplicate episode assignment")

    if any(not r.assigned_before_outcome for r in rows):
        return AssignmentAudit(AssignmentState.CONTAMINATED, 0, "post-outcome cohort assignment detected")

    if any(not r.assignment_hash for r in rows):
        return AssignmentAudit(AssignmentState.CONTAMINATED, 0, "missing assignment provenance hash")

    by_window: dict[str, set[str]] = {}
    for row in rows:
        cohort = row.assigned_cohort.upper()
        if cohort not in {"CONTROL", "CANARY"}:
            return AssignmentAudit(AssignmentState.CONTAMINATED, 0, "unknown cohort assignment")
        by_window.setdefault(row.window_id, set()).add(cohort)

    paired_windows = sum(1 for cohorts in by_window.values() if cohorts == {"CONTROL", "CANARY"})
    if paired_windows < min_windows:
        return AssignmentAudit(AssignmentState.INSUFFICIENT, paired_windows, "insufficient preregistered paired windows")

    return AssignmentAudit(AssignmentState.VALID, paired_windows, "cohort assignment provenance valid")
