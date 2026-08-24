from __future__ import annotations

from dataclasses import dataclass

from .cross_venue_saga import CompensationAction, SagaAssessment, SagaState
from .kill_switch import KillSwitch


SAGA_KILL_GUARD_VERSION = "saga-kill-guard-v1"


@dataclass(slots=True, frozen=True)
class SagaKillDirective:
    kill_switch_activated: bool
    reason: str | None
    version: str = SAGA_KILL_GUARD_VERSION


def enforce_saga_kill_guard(
    *,
    saga: SagaAssessment,
    kill_switch: KillSwitch,
) -> SagaKillDirective:
    severe = saga.state is SagaState.HALTED or saga.compensation in {
        CompensationAction.FLATTEN_EXPOSURE,
        CompensationAction.HALT_AND_RECONCILE,
    }
    if not severe:
        return SagaKillDirective(False, None)

    reason = "cross-venue saga entered fail-closed recovery"
    if saga.reason_codes:
        reason += ": " + ",".join(saga.reason_codes)
    kill_switch.activate(reason)
    return SagaKillDirective(True, reason)
