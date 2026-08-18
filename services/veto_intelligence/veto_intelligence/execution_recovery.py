from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


RECOVERY_VERSION = "execution-recovery-v1"


class RecoveryAction(StrEnum):
    CONTINUE = "CONTINUE"
    RECONCILE_ONLY = "RECONCILE_ONLY"
    CANCEL_UNPROTECTED = "CANCEL_UNPROTECTED"
    HALT_EXECUTION = "HALT_EXECUTION"


@dataclass(slots=True, frozen=True)
class RecoveryState:
    local_active_orders: int
    exchange_active_orders: int
    unresolved_incidents: int
    position_drift_detected: bool
    protective_stop_present: bool
    data_quality_score: float
    venue_health_score: float


@dataclass(slots=True, frozen=True)
class RecoveryDirective:
    action: RecoveryAction
    allow_new_entries: bool
    reasons: tuple[str, ...]
    version: str = RECOVERY_VERSION


def evaluate_recovery(state: RecoveryState) -> RecoveryDirective:
    reasons: list[str] = []
    if state.position_drift_detected:
        reasons.append("POSITION_DRIFT")
    if state.unresolved_incidents > 0:
        reasons.append("UNRESOLVED_RECONCILIATION_INCIDENTS")
    if state.data_quality_score < 70:
        reasons.append("DATA_QUALITY_DEGRADED")
    if state.venue_health_score < 70:
        reasons.append("VENUE_HEALTH_DEGRADED")
    if state.local_active_orders != state.exchange_active_orders:
        reasons.append("ACTIVE_ORDER_COUNT_MISMATCH")

    if state.position_drift_detected or state.unresolved_incidents > 0:
        return RecoveryDirective(RecoveryAction.HALT_EXECUTION, False, tuple(reasons))
    if not state.protective_stop_present and state.exchange_active_orders > 0:
        reasons.append("OPEN_EXPOSURE_WITHOUT_PROTECTIVE_STOP")
        return RecoveryDirective(RecoveryAction.CANCEL_UNPROTECTED, False, tuple(reasons))
    if reasons:
        return RecoveryDirective(RecoveryAction.RECONCILE_ONLY, False, tuple(reasons))
    return RecoveryDirective(RecoveryAction.CONTINUE, True, ())
