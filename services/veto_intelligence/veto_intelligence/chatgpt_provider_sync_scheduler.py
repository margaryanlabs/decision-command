from __future__ import annotations

import asyncio
import os
import time
from dataclasses import dataclass
from typing import Any

import asyncpg

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_provider_connections import ProviderConnection
from .chatgpt_provider_sync import CredentialResolver, sync_provider_portfolio


@dataclass(frozen=True)
class SyncCandidate:
    principal: PrivatePrincipal
    connection: ProviderConnection


def sync_interval_seconds() -> int:
    raw = os.getenv("VETO_PROVIDER_SYNC_INTERVAL_SECONDS", "60")
    try:
        value = int(raw)
    except ValueError as exc:
        raise RuntimeError("VETO_PROVIDER_SYNC_INTERVAL_SECONDS must be an integer") from exc
    if value < 15 or value > 3600:
        raise RuntimeError("VETO_PROVIDER_SYNC_INTERVAL_SECONDS must be between 15 and 3600")
    return value


async def load_sync_candidates(pool: asyncpg.Pool, *, stale_after_seconds: int) -> tuple[SyncCandidate, ...]:
    """Load active read-only connections due for refresh from trusted server-side state."""
    now = int(time.time())
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            select connection_id, tenant_id, owner_subject, provider, external_account_id,
                   credential_reference, credential_version, scopes, status, connected_at,
                   last_sync_at, expires_at
            from private.veto_provider_connections
            where revoked_at is null
              and status in ('ACTIVE','DEGRADED')
              and read_only = true
              and trading_enabled = false
              and (expires_at is null or expires_at > now())
              and (last_sync_at is null or last_sync_at < now() - ($1::int * interval '1 second'))
            order by coalesce(last_sync_at, connected_at) asc
            limit 100
            """,
            stale_after_seconds,
        )
    candidates: list[SyncCandidate] = []
    for row in rows:
        principal = PrivatePrincipal(
            subject=str(row["owner_subject"]),
            tenant_id=str(row["tenant_id"]),
            scopes=("portfolio:read",),
            issued_at=now,
            expires_at=now + max(120, stale_after_seconds * 2),
        )
        connection = ProviderConnection(
            connection_id=str(row["connection_id"]),
            provider=str(row["provider"]),
            external_account_id=None if row["external_account_id"] is None else str(row["external_account_id"]),
            credential_reference=str(row["credential_reference"]),
            credential_version=str(row["credential_version"]),
            scopes=tuple(str(scope) for scope in (row["scopes"] or [])),
            status=str(row["status"]),
            connected_at=row["connected_at"],
            last_sync_at=row["last_sync_at"],
            expires_at=row["expires_at"],
        )
        candidates.append(SyncCandidate(principal, connection))
    return tuple(candidates)


async def _mark_degraded(pool: asyncpg.Pool, candidate: SyncCandidate, error: Exception) -> None:
    async with pool.acquire() as conn:
        await conn.execute(
            """
            update private.veto_provider_connections
            set status='DEGRADED',
                metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
                    'last_sync_error', left($1, 300),
                    'last_sync_error_at', now()
                )
            where connection_id=$2 and tenant_id=$3 and owner_subject=$4 and revoked_at is null
            """,
            str(error),
            candidate.connection.connection_id,
            candidate.principal.tenant_id,
            candidate.principal.subject,
        )


async def run_provider_sync_once(
    pool: asyncpg.Pool,
    *,
    credential_resolver: CredentialResolver,
    stale_after_seconds: int | None = None,
) -> dict[str, Any]:
    interval = stale_after_seconds or sync_interval_seconds()
    candidates = await load_sync_candidates(pool, stale_after_seconds=interval)
    synced = 0
    failed = 0
    details: list[dict[str, Any]] = []
    for candidate in candidates:
        try:
            result = await sync_provider_portfolio(
                pool,
                principal=candidate.principal,
                connection=candidate.connection,
                credential_resolver=credential_resolver,
            )
            synced += 1
            details.append({"connection_id": candidate.connection.connection_id, "provider": result.provider, "status": "SYNCED", "position_count": result.position_count})
        except Exception as exc:
            failed += 1
            await _mark_degraded(pool, candidate, exc)
            details.append({"connection_id": candidate.connection.connection_id, "provider": candidate.connection.provider, "status": "DEGRADED", "error": str(exc)[:300]})
    return {"status": "COMPLETE", "candidates": len(candidates), "synced": synced, "failed": failed, "details": details}


async def run_provider_sync_forever(pool: asyncpg.Pool, *, credential_resolver: CredentialResolver) -> None:
    """Continuously refresh read-only provider snapshots; one failed account never stops others."""
    interval = sync_interval_seconds()
    while True:
        await run_provider_sync_once(pool, credential_resolver=credential_resolver, stale_after_seconds=interval)
        await asyncio.sleep(interval)
