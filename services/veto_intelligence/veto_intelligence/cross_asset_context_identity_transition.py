from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

TransitionState = Literal["READY", "APPLIED", "IDEMPOTENT", "RECONCILE", "BLOCKED"]

@dataclass(frozen=True)
class IdentityTransitionRequest:
    transition_key: str
    exact_context_key: str
    old_identity_id: str
    new_identity_id: str
    transition_type: Literal["SPLIT", "MERGE", "RECLASSIFY"]
    provenance_hash: str

@dataclass(frozen=True)
class IdentityTransitionSnapshot:
    old_state: Literal["ACTIVE", "DEPRECATED", "RESEARCH", "BLOCKED"] | None
    new_state: Literal["ACTIVE", "DEPRECATED", "RESEARCH", "BLOCKED"] | None
    applied_transition_key: str | None

@dataclass(frozen=True)
class IdentityTransitionDecision:
    state: TransitionState
    action: Literal["APPLY_TRANSACTION", "NOOP", "RECONCILE", "BLOCK"]
    reason: str


def assess_identity_transition(request: IdentityTransitionRequest, snapshot: IdentityTransitionSnapshot) -> IdentityTransitionDecision:
    if not request.transition_key or not request.provenance_hash:
        return IdentityTransitionDecision("BLOCKED", "BLOCK", "transition key and provenance are required")
    if request.old_identity_id == request.new_identity_id:
        return IdentityTransitionDecision("BLOCKED", "BLOCK", "new identity must differ from old identity")

    if snapshot.applied_transition_key:
        if snapshot.applied_transition_key == request.transition_key and snapshot.old_state == "DEPRECATED" and snapshot.new_state == "ACTIVE":
            return IdentityTransitionDecision("IDEMPOTENT", "NOOP", "transition already committed successfully")
        if snapshot.applied_transition_key == request.transition_key:
            return IdentityTransitionDecision("RECONCILE", "RECONCILE", "transition key exists but terminal identity states are incomplete")
        return IdentityTransitionDecision("BLOCKED", "BLOCK", "identity pair already references a different transition key")

    if snapshot.old_state == "ACTIVE" and snapshot.new_state in {None, "RESEARCH"}:
        return IdentityTransitionDecision("READY", "APPLY_TRANSACTION", "atomic deprecate+activate transaction may proceed")

    if snapshot.old_state == "DEPRECATED" and snapshot.new_state == "ACTIVE":
        return IdentityTransitionDecision("RECONCILE", "RECONCILE", "terminal states exist without transition journal; verify and backfill journal")

    # Partial/crash states must never be repaired by blindly activating/deprecating one side.
    if snapshot.old_state != "ACTIVE" or snapshot.new_state == "ACTIVE":
        return IdentityTransitionDecision("RECONCILE", "RECONCILE", "partial or conflicting identity state requires transactional reconciliation")

    return IdentityTransitionDecision("BLOCKED", "BLOCK", "identity transition cannot be proven safe")
