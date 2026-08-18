from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

FenceState = Literal["OWNER", "STALE_OWNER", "EXPIRED", "BLOCKED"]


@dataclass(frozen=True)
class TransitionLease:
    exact_context_key: str
    owner_id: str
    fencing_epoch: int
    lease_expires_at: datetime
    provenance_hash: str


@dataclass(frozen=True)
class FenceDecision:
    state: FenceState
    write_allowed: bool
    current_epoch: int
    reason: str


def validate_transition_fence(
    *,
    presented: TransitionLease,
    authoritative: TransitionLease,
    now: datetime | None = None,
) -> FenceDecision:
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    if presented.exact_context_key != authoritative.exact_context_key:
        return FenceDecision("BLOCKED", False, authoritative.fencing_epoch, "lease context does not match authoritative context")
    if not presented.provenance_hash or not authoritative.provenance_hash:
        return FenceDecision("BLOCKED", False, authoritative.fencing_epoch, "lease provenance is missing")
    if presented.fencing_epoch < authoritative.fencing_epoch:
        return FenceDecision("STALE_OWNER", False, authoritative.fencing_epoch, "presented fencing epoch is stale")
    if presented.fencing_epoch > authoritative.fencing_epoch:
        return FenceDecision("BLOCKED", False, authoritative.fencing_epoch, "presented epoch is ahead of authoritative storage")
    if presented.owner_id != authoritative.owner_id:
        return FenceDecision("STALE_OWNER", False, authoritative.fencing_epoch, "owner changed while worker was disconnected")
    if authoritative.lease_expires_at <= now or presented.lease_expires_at <= now:
        return FenceDecision("EXPIRED", False, authoritative.fencing_epoch, "transition lease expired")
    if presented.provenance_hash != authoritative.provenance_hash:
        return FenceDecision("BLOCKED", False, authoritative.fencing_epoch, "lease provenance mismatch")
    return FenceDecision("OWNER", True, authoritative.fencing_epoch, "worker owns current unexpired fencing epoch")


def learning_write_allowed(*, identity_epoch: int, authoritative_epoch: int, identity_active: bool) -> bool:
    return identity_active and identity_epoch == authoritative_epoch and authoritative_epoch > 0
