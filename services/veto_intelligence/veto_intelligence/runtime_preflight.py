from __future__ import annotations

from dataclasses import dataclass

from .execution_audit_trail import ExecutionAuditEvent, verify_audit_chain
from .kill_switch import KillSwitchState
from .readiness_manifest import ReadinessManifest
from .recovery_drills import RecoveryReadiness


RUNTIME_PREFLIGHT_VERSION = "runtime-preflight-v1"


@dataclass(slots=True, frozen=True)
class RuntimePreflight:
    ready: bool
    blockers: tuple[str, ...]
    version: str = RUNTIME_PREFLIGHT_VERSION


def evaluate_runtime_preflight(
    *,
    manifest: ReadinessManifest,
    recovery: RecoveryReadiness,
    kill_switch: KillSwitchState,
    audit_events: tuple[ExecutionAuditEvent, ...],
    require_production_manifest: bool = False,
) -> RuntimePreflight:
    blockers: list[str] = []

    if require_production_manifest and not manifest.production_ready:
        blockers.extend(f"MANIFEST:{item}" for item in manifest.live_blockers)

    if not recovery.ready or recovery.failed > 0:
        blockers.append("RECOVERY_DRILLS_NOT_READY")

    if kill_switch.active:
        blockers.append("GLOBAL_KILL_SWITCH_ACTIVE")

    if audit_events:
        valid, reasons = verify_audit_chain(audit_events)
        if not valid:
            blockers.extend(f"AUDIT:{reason}" for reason in reasons)

    blockers = list(dict.fromkeys(blockers))
    return RuntimePreflight(not blockers, tuple(blockers))
