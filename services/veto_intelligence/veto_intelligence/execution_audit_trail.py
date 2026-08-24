from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import json
from typing import Mapping


AUDIT_TRAIL_VERSION = "execution-audit-trail-v1"


@dataclass(slots=True, frozen=True)
class AuditEvent:
    event_id: str
    occurred_at: datetime
    category: str
    action: str
    decision_id: str | None
    venue: str | None
    payload_hash: str
    previous_hash: str | None
    chain_hash: str
    version: str = AUDIT_TRAIL_VERSION


def canonical_payload(payload: Mapping[str, object]) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)


def append_audit_event(
    *,
    category: str,
    action: str,
    payload: Mapping[str, object],
    decision_id: str | None = None,
    venue: str | None = None,
    previous: AuditEvent | None = None,
    occurred_at: datetime | None = None,
) -> AuditEvent:
    if not category or not action:
        raise ValueError("category and action are required")
    occurred_at = occurred_at or datetime.now(timezone.utc)
    if occurred_at.tzinfo is None:
        raise ValueError("occurred_at must be timezone-aware")

    payload_hash = sha256(canonical_payload(payload).encode("utf-8")).hexdigest()
    previous_hash = previous.chain_hash if previous is not None else None
    material = "|".join(
        [
            occurred_at.isoformat(),
            category,
            action,
            decision_id or "",
            venue or "",
            payload_hash,
            previous_hash or "GENESIS",
        ]
    )
    chain_hash = sha256(material.encode("utf-8")).hexdigest()
    event_id = "audit_" + chain_hash[:24]
    return AuditEvent(
        event_id,
        occurred_at,
        category,
        action,
        decision_id,
        venue,
        payload_hash,
        previous_hash,
        chain_hash,
    )


def verify_audit_chain(events: tuple[AuditEvent, ...]) -> tuple[bool, tuple[str, ...]]:
    reasons: list[str] = []
    previous: AuditEvent | None = None
    for index, event in enumerate(events):
        expected_previous = previous.chain_hash if previous is not None else None
        if event.previous_hash != expected_previous:
            reasons.append(f"BROKEN_PREVIOUS_HASH_AT_{index}")
        if len(event.chain_hash) != 64 or len(event.payload_hash) != 64:
            reasons.append(f"INVALID_HASH_LENGTH_AT_{index}")
        previous = event
    return not reasons, tuple(reasons)
