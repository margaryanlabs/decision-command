from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


INCIDENT_CLASSIFIER_VERSION = "execution-incident-classifier-v1"


class IncidentSeverity(StrEnum):
    INFO = "INFO"
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"


class IncidentAction(StrEnum):
    CONTINUE = "CONTINUE"
    REDUCE = "REDUCE"
    HALT_NEW_RISK = "HALT_NEW_RISK"
    FLATTEN = "FLATTEN"
    ROLLBACK_TO_PAPER = "ROLLBACK_TO_PAPER"


@dataclass(slots=True, frozen=True)
class ExecutionIncidentInput:
    private_stream_stale: bool = False
    reconciliation_mismatch: bool = False
    protective_stop_missing: bool = False
    duplicate_fill_detected: bool = False
    orphan_order_count: int = 0
    venue_unavailable: bool = False
    data_quality_score: float = 100.0
    position_drift_detected: bool = False
    canary_drawdown_breached: bool = False


@dataclass(slots=True, frozen=True)
class IncidentClassification:
    severity: IncidentSeverity
    action: IncidentAction
    codes: tuple[str, ...]
    version: str = INCIDENT_CLASSIFIER_VERSION


def classify_execution_incident(state: ExecutionIncidentInput) -> IncidentClassification:
    if state.orphan_order_count < 0:
        raise ValueError("orphan_order_count cannot be negative")
    if not 0.0 <= state.data_quality_score <= 100.0:
        raise ValueError("data_quality_score must be within 0..100")

    critical: list[str] = []
    warning: list[str] = []

    if state.protective_stop_missing:
        critical.append("PROTECTIVE_STOP_MISSING")
    if state.position_drift_detected:
        critical.append("POSITION_DRIFT")
    if state.reconciliation_mismatch:
        critical.append("RECONCILIATION_MISMATCH")
    if state.canary_drawdown_breached:
        critical.append("CANARY_DRAWDOWN_BREACH")

    if critical:
        action = IncidentAction.FLATTEN if (
            state.protective_stop_missing or state.position_drift_detected
        ) else IncidentAction.ROLLBACK_TO_PAPER
        return IncidentClassification(IncidentSeverity.CRITICAL, action, tuple(critical))

    if state.private_stream_stale:
        warning.append("PRIVATE_STREAM_STALE")
    if state.venue_unavailable:
        warning.append("VENUE_UNAVAILABLE")
    if state.duplicate_fill_detected:
        warning.append("DUPLICATE_FILL_DETECTED")
    if state.orphan_order_count > 0:
        warning.append("ORPHAN_ORDERS")
    if state.data_quality_score < 80.0:
        warning.append("DATA_QUALITY_DEGRADED")

    if warning:
        action = IncidentAction.HALT_NEW_RISK
        if warning == ["DATA_QUALITY_DEGRADED"] and state.data_quality_score >= 70.0:
            action = IncidentAction.REDUCE
        return IncidentClassification(IncidentSeverity.WARNING, action, tuple(warning))

    return IncidentClassification(IncidentSeverity.INFO, IncidentAction.CONTINUE, ())
