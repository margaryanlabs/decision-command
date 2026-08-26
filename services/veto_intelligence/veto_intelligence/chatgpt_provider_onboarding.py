from __future__ import annotations

import hashlib
import hmac
import time
from dataclasses import dataclass
from typing import Any, Mapping
from urllib.parse import urlencode

import asyncpg
import httpx

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_provider_connections import ProviderConnection
from .chatgpt_provider_connection_lifecycle import ProviderConnectionLifecycle
from .chatgpt_provider_credentials import FileCredentialResolver
from .chatgpt_provider_permissions import (
    ProviderPermissionVerification,
    verify_binance_permissions,
    verify_bybit_permissions,
)
from .chatgpt_provider_sync import sync_provider_portfolio


ONBOARDING_VERSION = "provider-onboarding-v1"


@dataclass(frozen=True)
class ProviderOnboardingResult:
    status: str
    connection_id: str
    provider: str
    verified_read_only: bool
    first_sync_status: str
    portfolio_id: str | None
    reasons: tuple[str, ...]


def _require_credential(credentials: Mapping[str, str], key: str) -> str:
    value = str(credentials.get(key) or "").strip()
    if not value:
        raise ValueError(f"provider credential {key} is required")
    return value


async def _load_owner_connection(
    pool: asyncpg.Pool,
    *,
    principal: PrivatePrincipal,
    connection_id: str,
) -> ProviderConnection:
    principal.require_scope("portfolio:read")
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            select connection_id, provider, external_account_id, credential_reference,
                   credential_version, scopes, status, connected_at, last_sync_at, expires_at
            from private.veto_provider_connections
            where connection_id=$1 and tenant_id=$2 and owner_subject=$3 and revoked_at is null
            """,
            connection_id,
            principal.tenant_id,
            principal.subject,
        )
    if row is None:
        raise ValueError("provider connection unavailable for authenticated principal")
    return ProviderConnection(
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


async def _fetch_binance_permissions(client: httpx.AsyncClient, credentials: Mapping[str, str]) -> Mapping[str, Any]:
    api_key = _require_credential(credentials, "api_key")
    secret = _require_credential(credentials, "api_secret")
    params: dict[str, Any] = {"timestamp": int(time.time() * 1000), "recvWindow": 5000}
    query = urlencode(params)
    params["signature"] = hmac.new(secret.encode(), query.encode(), hashlib.sha256).hexdigest()
    response = await client.get(
        "https://api.binance.com/sapi/v1/account/apiRestrictions",
        params=params,
        headers={"X-MBX-APIKEY": api_key},
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict):
        raise ValueError("Binance permission response must be an object")
    return payload


async def _fetch_bybit_permissions(client: httpx.AsyncClient, credentials: Mapping[str, str]) -> Mapping[str, Any]:
    api_key = _require_credential(credentials, "api_key")
    secret = _require_credential(credentials, "api_secret")
    recv_window = "5000"
    timestamp = str(int(time.time() * 1000))
    query = ""
    signature_payload = f"{timestamp}{api_key}{recv_window}{query}"
    signature = hmac.new(secret.encode(), signature_payload.encode(), hashlib.sha256).hexdigest()
    response = await client.get(
        "https://api.bybit.com/v5/user/query-api",
        headers={
            "X-BAPI-API-KEY": api_key,
            "X-BAPI-TIMESTAMP": timestamp,
            "X-BAPI-RECV-WINDOW": recv_window,
            "X-BAPI-SIGN": signature,
        },
    )
    response.raise_for_status()
    body = response.json()
    if not isinstance(body, dict) or int(body.get("retCode", -1)) != 0:
        raise ValueError(f"Bybit permission API error: {(body or {}).get('retMsg', 'unknown error') if isinstance(body, dict) else 'malformed response'}")
    result = body.get("result") or {}
    if not isinstance(result, dict):
        raise ValueError("Bybit permission response must be an object")
    return result


async def fetch_and_verify_permissions(
    provider: str,
    *,
    credentials: Mapping[str, str],
    client: httpx.AsyncClient,
) -> ProviderPermissionVerification:
    if provider == "BINANCE":
        payload = await _fetch_binance_permissions(client, credentials)
        return verify_binance_permissions(payload)
    if provider == "BYBIT":
        payload = await _fetch_bybit_permissions(client, credentials)
        return verify_bybit_permissions(payload)
    raise ValueError("provider onboarding adapter not implemented")


async def onboard_provider_connection(
    pool: asyncpg.Pool,
    *,
    principal: PrivatePrincipal,
    connection_id: str,
    credential_resolver: FileCredentialResolver | None = None,
    client: httpx.AsyncClient | None = None,
) -> ProviderOnboardingResult:
    """Verify read-only provider permissions, activate, then perform the first portfolio sync.

    A connection is never activated merely because credentials resolve. Any write-capable
    or incomplete permission payload is rejected. No order/transfer endpoint is exposed.
    """
    resolver = credential_resolver or FileCredentialResolver()
    connection = await _load_owner_connection(pool, principal=principal, connection_id=connection_id)
    if connection.status not in {"PENDING", "DEGRADED"}:
        raise ValueError("provider connection must be pending or degraded before onboarding verification")

    credentials = await resolver.resolve(connection.credential_reference, connection.credential_version)
    own_client = client is None
    http = client or httpx.AsyncClient(timeout=10.0)
    try:
        verification = await fetch_and_verify_permissions(connection.provider, credentials=credentials, client=http)
        if not verification.verified_read_only:
            async with pool.acquire() as conn:
                await conn.execute(
                    """
                    update private.veto_provider_connections
                    set status='DEGRADED',
                        metadata=coalesce(metadata,'{}'::jsonb) || jsonb_build_object(
                          'permission_verification','REJECTED',
                          'permission_reasons',$1::jsonb,
                          'permission_checked_at',now()
                        )
                    where connection_id=$2 and tenant_id=$3 and owner_subject=$4 and revoked_at is null
                    """,
                    __import__("json").dumps(list(verification.reasons)),
                    connection.connection_id,
                    principal.tenant_id,
                    principal.subject,
                )
            return ProviderOnboardingResult(
                "REJECTED_WRITE_CAPABLE_OR_UNVERIFIED",
                connection.connection_id,
                connection.provider,
                False,
                "NOT_ATTEMPTED",
                None,
                verification.reasons,
            )

        lifecycle = ProviderConnectionLifecycle(pool, resolver=resolver)
        await lifecycle.activate_after_read_only_verification(
            principal,
            connection_id=connection.connection_id,
            read_only_verified=True,
        )
        active_connection = await _load_owner_connection(pool, principal=principal, connection_id=connection.connection_id)
        sync = await sync_provider_portfolio(
            pool,
            principal=principal,
            connection=active_connection,
            credential_resolver=resolver,
            client=http,
        )
        return ProviderOnboardingResult(
            "ACTIVE",
            connection.connection_id,
            connection.provider,
            True,
            "SYNCED",
            sync.portfolio_id,
            (),
        )
    finally:
        if own_client:
            await http.aclose()
