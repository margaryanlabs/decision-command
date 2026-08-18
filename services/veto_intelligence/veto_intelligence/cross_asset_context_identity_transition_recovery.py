from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

RecoveryState = Literal["CLEAN", "IDEMPOTENT", "RECONCILE", "BLOCKED"]

@dataclass(frozen=True)
class TransitionRecoveryRecord:
    transition_key: str
    journal_state: Literal["APPLIED", "RECONCILE", "BLOCKED"] | None
    old_identity_state: Literal["ACTIVE", "DEPRECATED", "RESEARCH", "BLOCKED"] | None
    new_identity_state: Literal["ACTIVE", "DEPRECATED", "RESEARCH", "BLOCKED"] | None
    old_identity_id: str
    new_identity_id: str
    exact_context_key: str
    provenance_valid: bool

@dataclass(frozen=True)
class TransitionRecoveryDecision:
    state: RecoveryState
    allow_runtime_use: bool
    reason: str


def reconcile_identity_transition(record: TransitionRecoveryRecord) -> TransitionRecoveryDecision:
    if not record.transition_key or not record.provenance_valid:
        return TransitionRecoveryDecision("BLOCKED", False, "missing transition key or invalid provenance")
    if record.old_identity_id == record.new_identity_id:
        return TransitionRecoveryDecision("BLOCKED", False, "identity transition is self-referential")

    if record.journal_state == "APPLIED":
        if record.old_identity_state == "DEPRECATED" and record.new_identity_state == "ACTIVE":
            return TransitionRecoveryDecision("IDEMPOTENT", True, "journal and terminal identity states agree")
        return TransitionRecoveryDecision("RECONCILE", False, "APPLIED journal disagrees with identity states")

    if record.journal_state in {"RECONCILE", "BLOCKED"}:
        return TransitionRecoveryDecision("RECONCILE" if record.journal_state == "RECONCILE" else "BLOCKED", False, "transition journal is not terminal-clean")

    if record.journal_state is None:
        if record.old_identity_state == "ACTIVE" and record.new_identity_state in {None, "RESEARCH"}:
            return TransitionRecoveryDecision("CLEAN", True, "no committed transition exists; old identity remains authoritative")
        if record.old_identity_state == "DEPRECATED" and record.new_identity_state == "ACTIVE":
            return TransitionRecoveryDecision("RECONCILE", False, "terminal identities exist without transition journal")
        return TransitionRecoveryDecision("RECONCILE", False, "ambiguous identity states without transition journal")

    return TransitionRecoveryDecision("BLOCKED", False, "unknown transition recovery state")
