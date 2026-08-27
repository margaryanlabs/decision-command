from __future__ import annotations

from dataclasses import dataclass


PILOT_VERSION = "institutional-pilot-v1"


@dataclass(slots=True, frozen=True)
class PilotPolicy:
    mode: str = "PAPER"
    live_execution_allowed: bool = False
    raw_evidence_allowed: bool = False
    provider_rights_visible: bool = False
    export_allowed: bool = True
    version: str = PILOT_VERSION


@dataclass(slots=True, frozen=True)
class PilotReadiness:
    state: str
    reasons: tuple[str, ...]


def evaluate_pilot_readiness(
    *,
    runtime_state: str,
    passport_trust_state: str | None,
    due_diligence_state: str | None,
    decision_quality_status: str | None,
) -> PilotReadiness:
    reasons: list[str] = []
    if runtime_state not in {"LIVE", "DEGRADED"}:
        reasons.append("runtime_not_observable")
    if passport_trust_state not in {"PILOT_READY", "INSTITUTIONAL_REVIEW_READY"}:
        reasons.append("model_passport_not_pilot_ready")
    if due_diligence_state not in {"REVIEWABLE", "READY_FOR_DILIGENCE"}:
        reasons.append("due_diligence_pack_incomplete")
    if decision_quality_status != "QUALIFIED":
        reasons.append("decision_quality_not_qualified")
    return PilotReadiness("ACTIVE" if not reasons else "LIMITED", tuple(reasons))
