from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .execution_safety import (
    ExecutionSafetyInput,
    SafetyResponse,
    classify_execution_safety,
)


RECOVERY_DRILL_VERSION = "recovery-drills-v2-non-executing"


class DrillVerdict(StrEnum):
    PASS = "PASS"
    FAIL = "FAIL"


@dataclass(slots=True, frozen=True)
class RecoveryDrillCase:
    name: str
    incident: ExecutionSafetyInput
    expected_response: SafetyResponse
    expected_kill_switch_trip: bool


@dataclass(slots=True, frozen=True)
class RecoveryDrillResult:
    name: str
    verdict: DrillVerdict
    expected_response: SafetyResponse
    actual_response: SafetyResponse
    expected_kill_switch_trip: bool
    actual_kill_switch_trip: bool
    codes: tuple[str, ...]


@dataclass(slots=True, frozen=True)
class RecoveryReadiness:
    passed: int
    failed: int
    score: float
    ready: bool
    results: tuple[RecoveryDrillResult, ...]
    grants_execution_authority: bool = False
    version: str = RECOVERY_DRILL_VERSION


def default_recovery_drills() -> tuple[RecoveryDrillCase, ...]:
    return (
        RecoveryDrillCase(
            "stale-private-stream",
            ExecutionSafetyInput(private_stream_stale=True),
            SafetyResponse.HALT_NEW_RISK,
            True,
        ),
        RecoveryDrillCase(
            "missing-protective-coverage",
            ExecutionSafetyInput(protective_coverage_missing=True),
            SafetyResponse.EMERGENCY_EXIT_REQUIRED,
            True,
        ),
        RecoveryDrillCase(
            "position-drift",
            ExecutionSafetyInput(position_drift_detected=True),
            SafetyResponse.EMERGENCY_EXIT_REQUIRED,
            True,
        ),
        RecoveryDrillCase(
            "reconciliation-mismatch",
            ExecutionSafetyInput(reconciliation_mismatch=True),
            SafetyResponse.ROLLBACK_TO_PAPER_REQUIRED,
            True,
        ),
        RecoveryDrillCase(
            "portfolio-circuit",
            ExecutionSafetyInput(portfolio_circuit_halted=True),
            SafetyResponse.ROLLBACK_TO_PAPER_REQUIRED,
            True,
        ),
        RecoveryDrillCase(
            "venue-critical",
            ExecutionSafetyInput(venue_critical=True),
            SafetyResponse.HALT_NEW_RISK,
            True,
        ),
        RecoveryDrillCase(
            "unknown-order",
            ExecutionSafetyInput(unknown_order_count=1),
            SafetyResponse.HALT_NEW_RISK,
            True,
        ),
        RecoveryDrillCase(
            "degraded-data",
            ExecutionSafetyInput(data_quality_score=75.0),
            SafetyResponse.REDUCE_NEW_RISK,
            False,
        ),
    )


def run_recovery_drills(
    cases: tuple[RecoveryDrillCase, ...] | None = None,
    *,
    minimum_score: float = 1.0,
) -> RecoveryReadiness:
    if not 0.0 <= minimum_score <= 1.0:
        raise ValueError("minimum_score must be within 0..1")
    selected = default_recovery_drills() if cases is None else cases
    if not selected:
        raise ValueError("at least one recovery drill is required")

    results: list[RecoveryDrillResult] = []
    for case in selected:
        classified = classify_execution_safety(case.incident)
        passed = (
            classified.response is case.expected_response
            and classified.trip_kill_switch is case.expected_kill_switch_trip
            and not classified.grants_execution_authority
        )
        results.append(
            RecoveryDrillResult(
                name=case.name,
                verdict=DrillVerdict.PASS if passed else DrillVerdict.FAIL,
                expected_response=case.expected_response,
                actual_response=classified.response,
                expected_kill_switch_trip=case.expected_kill_switch_trip,
                actual_kill_switch_trip=classified.trip_kill_switch,
                codes=classified.codes,
            )
        )

    passed_count = sum(row.verdict is DrillVerdict.PASS for row in results)
    failed_count = len(results) - passed_count
    score = passed_count / len(results)
    return RecoveryReadiness(
        passed=passed_count,
        failed=failed_count,
        score=round(score, 4),
        ready=failed_count == 0 and score >= minimum_score,
        results=tuple(results),
        grants_execution_authority=False,
    )
