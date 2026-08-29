from __future__ import annotations

import secrets
from dataclasses import dataclass
from typing import Any

import asyncpg

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_provider_connections import PROVIDER_CONNECTION_SCOPE, sanitize_provider
from .chatgpt_provider_credentials import FileCredentialResolver


LIFECYCLE_VERSION = "provider-connection-lifecycle-v1"


@dataclass(frozen=True)
class ConnectionLifecycleResult:
    connection_id: str
    provider: str
    status: str
    credential_version: str


class ProviderConnectionLifecycle:
    """Create, verify, rotate and revoke read-only provider connections.

    This layer never accepts raw provider API keys. It receives only a logical
    credential reference/version that resolves in an external secret mount or vault.
    Every mutation is owner-scoped through a verified PrivatePrincipal.
    """

    def __init__(self, pool: asyncpg.Pool, *, resolver: FileCredentialResolver | None = None):
        self.pool = pool
        self.resolver = resolver or FileCredentialResolver()

    async def create_pending(
        self,
        principal: PrivatePrincipal,
        *,
        provider: str,
        credential_reference: str,
        credential_version: str,
        external_account_id: str | None = None,
        scopes: tuple[str, ...] = ("account:read", "positions:read"),
    ) -> ConnectionLifecycleResult:
        principal.require_scope(PROVIDER_CONNECTION_SCOPE)
        clean_provider = sanitize_provider(provider)
        reference = self.resolver._validate_reference(credential_reference)
        version = str(credential_version or "").strip()
        if not version or len(version) > 80:
            raise ValueError("credential_version is required and must be bounded")
        await self.resolver.resolve(reference, version)
        connection_id = f"pc_{secrets.token_hex(12)}"
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                insert into private.veto_provider_connections(
                    connection_id, tenant_id, owner_subject, provider, external_account_id,
                    credential_reference, credential_version, scopes, read_only,
                    trading_enabled, status
                ) values($1,$2,$3,$4,$5,$6,$7,$8,true,false,'PENDING')
                """,
                connection_id,
                principal.tenant_id,
                principal.subject,
                clean_provider,
                None if external_account_id is None else str(external_account_id)[:200],
                reference,
                version,
                list(scopes),
            )
        return ConnectionLifecycleResult(connection_id, clean_provider, "PENDING", version)

    async def activate_after_read_only_verification(
        self,
        principal: PrivatePrincipal,
        *,
        connection_id: str,
        read_only_verified: bool,
    ) -> ConnectionLifecycleResult:
        principal.require_scope(PROVIDER_CONNECTION_SCOPE)
        if read_only_verified is not True:
            raise ValueError("connection cannot be activated without verified read-only provider permissions")
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                update private.veto_provider_connections
                set status='ACTIVE', verified_read_only_at=now()
                where connection_id=$1 and tenant_id=$2 and owner_subject=$3
                  and revoked_at is null and status in ('PENDING','DEGRADED')
                  and read_only=true and trading_enabled=false
                returning provider, credential_version
                """,
                connection_id,
                principal.tenant_id,
                principal.subject,
            )
        if row is None:
            raise ValueError("provider connection unavailable for activation")
        return ConnectionLifecycleResult(connection_id, str(row["provider"]), "ACTIVE", str(row["credential_version"]))

    async def rotate_credentials(
        self,
        principal: PrivatePrincipal,
        *,
        connection_id: str,
        credential_reference: str,
        credential_version: str,
    ) -> ConnectionLifecycleResult:
        principal.require_scope(PROVIDER_CONNECTION_SCOPE)
        reference = self.resolver._validate_reference(credential_reference)
        version = str(credential_version or "").strip()
        if not version or len(version) > 80:
            raise ValueError("credential_version is required and must be bounded")
        await self.resolver.resolve(reference, version)
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                update private.veto_provider_connections
                set credential_reference=$1, credential_version=$2, rotated_at=now(),
                    status='PENDING', verified_read_only_at=null
                where connection_id=$3 and tenant_id=$4 and owner_subject=$5
                  and revoked_at is null and trading_enabled=false and read_only=true
                returning provider
                """,
                reference,
                version,
                connection_id,
                principal.tenant_id,
                principal.subject,
            )
        if row is None:
            raise ValueError("provider connection unavailable for rotation")
        return ConnectionLifecycleResult(connection_id, str(row["provider"]), "PENDING", version)

    async def revoke(self, principal: PrivatePrincipal, *, connection_id: str) -> dict[str, Any]:
        principal.require_scope(PROVIDER_CONNECTION_SCOPE)
        async with self.pool.acquire() as conn:
            status = await conn.execute(
                """
                update private.veto_provider_connections
                set status='REVOKED', revoked_at=now()
                where connection_id=$1 and tenant_id=$2 and owner_subject=$3 and revoked_at is null
                """,
                connection_id,
                principal.tenant_id,
                principal.subject,
            )
        if status.endswith(" 0"):
            raise ValueError("provider connection unavailable for revoke")
        return {
            "status": "REVOKED",
            "connection_id": connection_id,
            "trading_enabled": False,
            "version": LIFECYCLE_VERSION,
        }
