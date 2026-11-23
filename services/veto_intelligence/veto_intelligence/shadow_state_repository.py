"""Append-once private research persistence for point-in-time belief snapshots.

Opt-in writer only: this module is not imported by a production score, risk,
admission, or execution path. A snapshot must have been collected no later
than its existing immutable decision. Historical decision backfills based on
current market state are forbidden.
"""
from __future__ import annotations

import json
from datetime import timezone
from uuid import UUID

import asyncpg

from .market_state_snapshot import (
    PRODUCTION_DECISION_AUTHORITY,
    RESEARCH_STATUS,
    ShadowMarketSnapshot,
    create_shadow_snapshot,
    snapshot_payload,
)


async def persist_shadow_market_snapshot(
    connection: asyncpg.Connection,
    *,
    snapshot: ShadowMarketSnapshot,
    feature_snapshot_reference: str,
    source_lineage_references: tuple[str, ...] = (),
) -> bool:
    """Persist once; False means an identical record already exists.

    Raises for a missing decision, information captured after the decision,
    mismatched source reference, bad snapshot hash, or conflicting replay. The
    function is intentionally NOT wired into live decision persistence.
    """
    if RESEARCH_STATUS != "SHADOW" or PRODUCTION_DECISION_AUTHORITY is not False:
        raise RuntimeError("research-only persistence authority invariant failed")
    if not feature_snapshot_reference.strip():
        raise ValueError("feature_snapshot_reference must identify actual historical evidence")
    if (
        not isinstance(source_lineage_references, tuple)
        or any(not ref.strip() for ref in source_lineage_references)
        or len(set(source_lineage_references)) != len(source_lineage_references)
    ):
        raise ValueError("source lineage must be a unique tuple of nonempty references")
    try:
        decision_uuid = UUID(snapshot.decision_id)
    except (ValueError, AttributeError) as exc:
        raise ValueError("snapshot decision_id must be a UUID") from exc
    if str(decision_uuid) != snapshot.decision_id:
        raise ValueError("snapshot decision_id must be a canonical UUID")
    verified = create_shadow_snapshot(
        decision_id=snapshot.decision_id, as_of=snapshot.as_of, states=snapshot.states
    )
    if snapshot.content_sha256 != verified.content_sha256 or snapshot.schema_version != verified.schema_version:
        raise ValueError("snapshot hash or schema version mismatch")
    if snapshot.production_decision_authority is not False:
        raise ValueError("production decision authority is forbidden")
    payload = snapshot_payload(snapshot)
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), allow_nan=False)

    async with connection.transaction():
        decision_row = await connection.fetchrow(
            """select created_at, feature_snapshot_reference
                 from veto.decision_records where decision_id=$1::uuid""",
            snapshot.decision_id,
        )
        if decision_row is None:
            raise ValueError("matching immutable decision record not found")
        created_at = decision_row["created_at"]
        if created_at.tzinfo is None:
            raise ValueError("decision timestamp must be timezone-aware")
        if snapshot.as_of.astimezone(timezone.utc) > created_at.astimezone(timezone.utc):
            raise ValueError("post-decision snapshot evidence is forbidden")
        if feature_snapshot_reference != decision_row["feature_snapshot_reference"]:
            raise ValueError("feature snapshot reference does not match decision lineage")

        inserted = await connection.fetchval(
            """insert into veto.shadow_market_state_snapshots(
                 decision_id, schema_version, as_of, feature_snapshot_reference,
                 source_lineage_references, content_sha256, payload,
                 research_status, production_decision_authority
               ) values($1::uuid, $2, $3, $4, $5::text[], $6, $7::jsonb, 'SHADOW', false)
               on conflict (decision_id, schema_version) do nothing
               returning snapshot_id::text""",
            snapshot.decision_id,
            snapshot.schema_version,
            snapshot.as_of,
            feature_snapshot_reference,
            list(source_lineage_references),
            snapshot.content_sha256,
            encoded,
        )
        if inserted is not None:
            return True
        stored = await connection.fetchrow(
            """select content_sha256, feature_snapshot_reference, source_lineage_references
                 from veto.shadow_market_state_snapshots
                where decision_id=$1::uuid and schema_version=$2""",
            snapshot.decision_id, snapshot.schema_version,
        )
        if stored is None:
            raise RuntimeError("shadow snapshot archive conflict could not be resolved")
        if (
            stored["content_sha256"] != snapshot.content_sha256
            or stored["feature_snapshot_reference"] != feature_snapshot_reference
            or tuple(stored["source_lineage_references"]) != source_lineage_references
        ):
            raise ValueError("conflicting research snapshot for immutable decision ID")
        return False
