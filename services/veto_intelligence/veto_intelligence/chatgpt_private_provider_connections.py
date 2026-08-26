from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import asyncpg

from .chatgpt_private_identity import PrivatePrincipal


PROVIDER_CONNECTION_SCOPE = "portfolio:read"
PROVIDER_CONNECTION_VERSION = "private-provider-connection-v1"
SUPPORTED_PROVIDERS = {"BINANCE", "BYBIT", "OKX", "COINBASE", "DERIBIT", "OTHER"}


@dataclass(slots=True, frozen=True)
class ProviderConnection:
    connection_id: str
    provider: str
    external_account_id: str | None
    credential_reference: str
    credential_version: str
    scopes: tuple[str, ...]
    status: str
    connected_at: Any
    last_sync_at: Any
    expires_at: Any


class PrivateProviderConnectionRepository:
    """Owner-scoped metadata for read-only external account connections.

    Raw API secrets/tokens are deliberately excluded. `credential_reference` must point
    to an external secrets/KMS system; this table never stores plaintext credentials.
    """

    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def list_active(self, principal: PrivatePrincipal) -> tuple[ProviderConnection, ...]:
        principal.require_scope(PROVIDER_CONNECTION_SCOPE)
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """
                select connection_id, provider, external_account_id, credential_reference,
                       credential_version, scopes, status, connected_at, last_sync_at, expires_at
                from private.veto_provider_connections
                where tenant_id = $1
                  and owner_subject = $2
                  and revoked_at is null
                  and status <> 'REVOKED'
                order by connected_at desc
                """,
                principal.tenant_id,
                principal.subject,
            )
        return tuple(
            ProviderConnection(
                connection_id=str(row["connection_id"]),
                provider=str(row["provider"]),
                external_account_id=(None if row["external_account_id"] is None else str(row["external_account_id"])),
                credential_reference=str(row["credential_reference"]),
                credential_version=str(row["credential_version"]),
                scopes=tuple(str(scope) for scope in (row["scopes"] or [])),
                status=str(row["status"]),
                connected_at=row["connected_at"],
                last_sync_at=row["last_sync_at"],
                expires_at=row["expires_at"],
            )
            for row in rows
        )


def sanitize_provider(provider: str) -> str:
    value = str(provider or "").strip().upper()
    if value not in SUPPORTED_PROVIDERS:
        raise ValueError("unsupported provider")
    return value


def connection_public_status(connection: ProviderConnection) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    expired = False
    if connection.expires_at is not None:
        expiry = connection.expires_at
        if getattr(expiry, "tzinfo", None) is None:
            expiry = expiry.replace(tzinfo=timezone.utc)
        expired = expiry <= now
    return {
        "connection_id": connection.connection_id,
        "provider": connection.provider,
        "status": "EXPIRED" if expired else connection.status,
        "read_only": True,
        "trading_enabled": False,
        "scopes": list(connection.scopes),
        "connected_at": connection.connected_at,
        "last_sync_at": connection.last_sync_at,
        "expires_at": connection.expires_at,
        "credential_storage": "EXTERNAL_REFERENCE_ONLY",
        "version": PROVIDER_CONNECTION_VERSION,
    }
