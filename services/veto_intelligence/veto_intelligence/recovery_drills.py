from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .execution_incidents import ExecutionIncidentInput, IncidentAction, classify_execution_incident


RECOVERY_DRILL_VERSION = "recovery-drills-v1"


class DrillVerdict(StrEnum):
    PASS = "PASS"
    FAIL = "FAIL"


@dataclass(slots=True, frozen=True)
class RecoveryDrillCase:
    name: str
    incident: ExecutionIncidentInput
    expected_action: IncidentAction


@dataclass(slots=True, frozen=True)
class RecoveryDrillResult:
    name: str
    verdict: DrillVerdict
    expected_action: IncidentAction
    actual_action: IncidentAction
    codes: tuple[str, ...]


@dataclass(slots=True, frozen=True)
class RecoveryReadiness:
    passed: int
    failed: int
    score: float
    ready: bool
    results: tuple[RecoveryDrillResult, ...]
    version: str = RECOVERY_DRILL_VERSION


def default_recovery_drills() -> tuple[RecoveryDrillCase, ...]:
    return (
        RecoveryDrillCase(
            "stale-private-stream",
            ExecutionIncidentInput(private_stream_stale=True),
            IncidentAction.HALT_NEW_RISK,
        ),
        RecoveryDrillCase(
            "missing-protective-stop",
            ExecutionIncidentInput(protective_stop_missing=True),
            IncidentAction.FLATTEN,
        ),
        RecoveryDrillCase(
            "position-drift",
            ExecutionIncidentInput(position_drift_detected=True),
            IncidentAction.FLATTEN,
        ),
        RecoveryDrillCase(
            "reconciliation-mismatch",
            ExecutionIncidentInput(reconciliation_mismatch=True),
            IncidentAction.ROLLBACK_TO_PAPER,
        ),
        RecoveryDrillCase(
            "venue-outage",
            ExecutionIncidentInput(venue_unavailable=True),
            IncidentAction.HALT_NEW_RISK,
        ),
        RecoveryDrillCase(
            "duplicate-fill",
            ExecutionIncidentInput(duplicate_fill_detected=True),
            IncidentAction.HALT_NEW_RISK,
        ),
        RecoveryDrillCase(
            "degraded-data",
            ExecutionIncidentInput(data_quality_score=75.0),
            IncidentAction.REDUCE,
        ),
        RecoveryDrillCase(
            "canary-drawdown",
            ExecutionIncidentInput(canary_drawdown_breached=True),
            IncidentAction.ROLLBACK_TO_PAPER,
        ),
    )


def run_recovery_drills(
    cases: tuple[RecoveryDrillCase, ...] | None = None,
    *,
    minimum_score: float = 1.0,
) -> RecoveryReadiness:
    if not 0.0 <= minimum_score <= 1.0:
        raise ValueError("minimum_score must be within 0..1")
    selected = cases or default_recovery_drills()
    if not selected:
        raise ValueError("at least one recovery drill is required")

    results: list[RecoveryDrillResult] = []
    for case in selected:
        classified = classify_execution_incident(case.incident)
        verdict = DrillVerdict.PASS if classified.action is case.expected_action else DrillVerdict.FAIL
        results.append(
            RecoveryDrillResult(
                case.name,
                verdict,
                case.expected_action,
                classified.action,
                classified.codes,
            )
        )

    passed = sum(1 for row in results if row.verdict is DrillVerdict.PASS)
    failed = len(results) - passed
    score = passed / len(results)
    return RecoveryReadiness(passed, failed, round(score, 4), score >= minimum_score, tuple(results))
