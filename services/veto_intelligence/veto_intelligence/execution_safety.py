from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


EXECUTION_SAFETY_VERSION = "execution-safety-v2-non-executing"


class SafetySeverity(StrEnum):
    INFO = "INFO"
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"


class SafetyResponse(StrEnum):
    CONTINUE = "CONTINUE"
    REDUCE_NEW_RISK = "REDUCE_NEW_RISK"
    HALT_NEW_RISK = "HALT_NEW_RISK"
    ROLLBACK_TO_PAPER_REQUIRED = "ROLLBACK_TO_PAPER_REQUIRED"
    EMERGENCY_EXIT_REQUIRED = "EMERGENCY_EXIT_REQUIRED"


@dataclass(slots=True, frozen=True)
class ExecutionSafetyInput:
    private_stream_stale: bool = False
    reconciliation_mismatch: bool = False
    protective_coverage_missing: bool = False
    duplicate_fill_detected: bool = False
    unknown_order_count: int = 0
    external_order_count: int = 0
    venue_critical: bool = False
    data_quality_score: float = 100.0
    position_drift_detected: bool = False
    portfolio_circuit_halted: bool = False
    proof_revoked: bool = False

    def __post_init__(self) -> None:
        if self.unknown_order_count < 0 or self.external_order_count < 0:
            raise ValueError("Order incident counts cannot be negative")
        if not 0.0 <= self.data_quality_score <= 100.0:
            raise ValueError("data_quality_score must be within 0..100")


@dataclass(slots=True, frozen=True)
class ExecutionSafetyDecision:
    severity: SafetySeverity
    response: SafetyResponse
    codes: tuple[str, ...]
    trip_kill_switch: bool
    grants_execution_authority: bool = False
    version: str = EXECUTION_SAFETY_VERSION


def classify_execution_safety(state: ExecutionSafetyInput) -> ExecutionSafetyDecision:
    """Classify execution incidents without performing recovery execution.

    EMERGENCY_EXIT_REQUIRED is evidence that an authorized recovery path must act;
    it is deliberately not a flatten/order command. This classifier can request a
    persistent kill-switch trip but cannot clear one or grant money authority.
    """
    emergency: list[str] = []
    rollback: list[str] = []
    halt: list[str] = []
    reduce: list[str] = []

    if state.protective_coverage_missing:
        emergency.append("PROTECTIVE_COVERAGE_MISSING")
    if state.position_drift_detected:
        emergency.append("POSITION_DRIFT_DETECTED")

    if state.reconciliation_mismatch:
        rollback.append("RECONCILIATION_MISMATCH")
    if state.portfolio_circuit_halted:
        rollback.append("PORTFOLIO_CIRCUIT_HALTED")
    if state.proof_revoked:
        rollback.append("PROOF_ELIGIBILITY_REVOKED")

    if state.private_stream_stale:
        halt.append("PRIVATE_STREAM_STALE")
    if state.duplicate_fill_detected:
        halt.append("DUPLICATE_FILL_DETECTED")
    if state.unknown_order_count > 0:
        halt.append("UNKNOWN_ORDERS_PRESENT")
    if state.external_order_count > 0:
        halt.append("UNOWNED_EXTERNAL_ORDERS_PRESENT")
    if state.venue_critical:
        halt.append("VENUE_CRITICAL")

    if state.data_quality_score < 70.0:
        halt.append("DATA_QUALITY_CRITICAL")
    elif state.data_quality_score < 80.0:
        reduce.append("DATA_QUALITY_DEGRADED")

    if emergency:
        return ExecutionSafetyDecision(
            severity=SafetySeverity.CRITICAL,
            response=SafetyResponse.EMERGENCY_EXIT_REQUIRED,
            codes=tuple(emergency + rollback + halt + reduce),
            trip_kill_switch=True,
        )
    if rollback:
        return ExecutionSafetyDecision(
            severity=SafetySeverity.CRITICAL,
            response=SafetyResponse.ROLLBACK_TO_PAPER_REQUIRED,
            codes=tuple(rollback + halt + reduce),
            trip_kill_switch=True,
        )
    if halt:
        return ExecutionSafetyDecision(
            severity=SafetySeverity.WARNING,
            response=SafetyResponse.HALT_NEW_RISK,
            codes=tuple(halt + reduce),
            trip_kill_switch=True,
        )
    if reduce:
        return ExecutionSafetyDecision(
            severity=SafetySeverity.WARNING,
            response=SafetyResponse.REDUCE_NEW_RISK,
            codes=tuple(reduce),
            trip_kill_switch=False,
        )
    return ExecutionSafetyDecision(
        severity=SafetySeverity.INFO,
        response=SafetyResponse.CONTINUE,
        codes=(),
        trip_kill_switch=False,
    )
