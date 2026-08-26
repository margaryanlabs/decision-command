from __future__ import annotations

import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from typing import Any, Mapping, Protocol
from urllib.parse import urlencode

import asyncpg
import httpx

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_provider_connections import ProviderConnection
from .chatgpt_provider_adapters import normalize_binance_positions, normalize_bybit_positions


class CredentialResolver(Protocol):
    async def resolve(self, reference: str, version: str) -> Mapping[str, str]: ...


@dataclass(frozen=True)
class ProviderSyncResult:
    provider: str
    portfolio_id: str
    position_count: int
    account_equity_usd: float
    observed_at_ms: int


def _require_credential(credentials: Mapping[str, str], key: str) -> str:
    value = str(credentials.get(key) or "").strip()
    if not value:
        raise ValueError(f"provider credential {key} is required")
    return value


def _binance_signature(secret: str, params: Mapping[str, Any]) -> str:
    query = urlencode(params)
    return hmac.new(secret.encode(), query.encode(), hashlib.sha256).hexdigest()


def _bybit_signature(secret: str, *, timestamp: str, api_key: str, recv_window: str, query: str) -> str:
    payload = f"{timestamp}{api_key}{recv_window}{query}"
    return hmac.new(secret.encode(), payload.encode(), hashlib.sha256).hexdigest()


async def _fetch_binance(client: httpx.AsyncClient, credentials: Mapping[str, str]) -> tuple[float, list[Mapping[str, Any]]]:
    api_key = _require_credential(credentials, "api_key")
    secret = _require_credential(credentials, "api_secret")
    timestamp = int(time.time() * 1000)
    params = {"timestamp": timestamp, "recvWindow": 5000}
    params["signature"] = _binance_signature(secret, params)
    headers = {"X-MBX-APIKEY": api_key}
    account = await client.get("https://fapi.binance.com/fapi/v2/account", params=params, headers=headers)
    account.raise_for_status()
    payload = account.json()
    equity = float(payload.get("totalWalletBalance") or payload.get("totalMarginBalance") or 0)
    if equity <= 0:
        raise ValueError("Binance account equity unavailable or non-positive")

    timestamp = int(time.time() * 1000)
    params = {"timestamp": timestamp, "recvWindow": 5000}
    params["signature"] = _binance_signature(secret, params)
    positions = await client.get("https://fapi.binance.com/fapi/v2/positionRisk", params=params, headers=headers)
    positions.raise_for_status()
    rows = positions.json()
    if not isinstance(rows, list):
        raise ValueError("Binance position response must be a list")
    return equity, rows


async def _fetch_bybit(client: httpx.AsyncClient, credentials: Mapping[str, str]) -> tuple[float, list[Mapping[str, Any]]]:
    api_key = _require_credential(credentials, "api_key")
    secret = _require_credential(credentials, "api_secret")
    recv_window = "5000"

    async def signed_get(path: str, params: Mapping[str, Any]) -> Any:
        query = urlencode(sorted((str(k), str(v)) for k, v in params.items()))
        timestamp = str(int(time.time() * 1000))
        signature = _bybit_signature(secret, timestamp=timestamp, api_key=api_key, recv_window=recv_window, query=query)
        headers = {
            "X-BAPI-API-KEY": api_key,
            "X-BAPI-TIMESTAMP": timestamp,
            "X-BAPI-RECV-WINDOW": recv_window,
            "X-BAPI-SIGN": signature,
        }
        response = await client.get(f"https://api.bybit.com{path}", params=params, headers=headers)
        response.raise_for_status()
        body = response.json()
        if int(body.get("retCode", -1)) != 0:
            raise ValueError(f"Bybit read-only API error: {body.get('retMsg', 'unknown error')}")
        return body.get("result") or {}

    wallet = await signed_get("/v5/account/wallet-balance", {"accountType": "UNIFIED"})
    accounts = wallet.get("list") or []
    if not accounts:
        raise ValueError("Bybit wallet balance unavailable")
    equity = float(accounts[0].get("totalEquity") or 0)
    if equity <= 0:
        raise ValueError("Bybit account equity unavailable or non-positive")

    result = await signed_get("/v5/position/list", {"category": "linear", "settleCoin": "USDT"})
    rows = result.get("list") or []
    if not isinstance(rows, list):
        raise ValueError("Bybit position response must be a list")
    return equity, rows


async def _persist_snapshot(
    pool: asyncpg.Pool,
    *,
    principal: PrivatePrincipal,
    connection: ProviderConnection,
    equity: float,
    positions: list[Any],
    observed_at_ms: int,
) -> str:
    portfolio_id = f"provider:{connection.connection_id}"
    source = connection.provider
    async with pool.acquire() as conn:
        async with conn.transaction():
            observed_at = await conn.fetchval("select to_timestamp($1::double precision / 1000.0)", observed_at_ms)
            await conn.execute(
                """insert into private.veto_portfolios(
                       portfolio_id,tenant_id,owner_subject,source,observed_at,account_equity_usd,
                       maximum_gross_leverage,maximum_asset_concentration)
                   values($1,$2,$3,$4,$5,$6,1.5,0.35)
                   on conflict do nothing""",
                portfolio_id, principal.tenant_id, principal.subject, source, observed_at, equity,
            )
            for item in positions:
                await conn.execute(
                    """insert into private.veto_portfolio_positions(
                           portfolio_id,tenant_id,owner_subject,observed_at,instrument_id,asset,
                           signed_notional_usd,factor_exposures)
                       values($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
                       on conflict do nothing""",
                    portfolio_id, principal.tenant_id, principal.subject, observed_at,
                    item.instrument, item.asset, item.signed_notional_usd, json.dumps(item.factor_exposures),
                )
            await conn.execute(
                """update private.veto_provider_connections
                   set last_sync_at=$1, status='ACTIVE'
                   where connection_id=$2 and tenant_id=$3 and owner_subject=$4 and revoked_at is null""",
                observed_at, connection.connection_id, principal.tenant_id, principal.subject,
            )
    return portfolio_id


async def sync_provider_portfolio(
    pool: asyncpg.Pool,
    *,
    principal: PrivatePrincipal,
    connection: ProviderConnection,
    credential_resolver: CredentialResolver,
    client: httpx.AsyncClient | None = None,
) -> ProviderSyncResult:
    """Read a provider account and atomically publish an owner-scoped VETO snapshot.

    This worker exposes no order-placement path. Credentials are resolved ephemerally
    from an external secret manager reference and never persisted in VETO tables.
    """
    principal.require_scope("portfolio:read")
    if connection.status == "REVOKED":
        raise ValueError("provider connection is revoked")
    credentials = await credential_resolver.resolve(connection.credential_reference, connection.credential_version)
    own_client = client is None
    http = client or httpx.AsyncClient(timeout=10.0)
    try:
        if connection.provider == "BINANCE":
            equity, raw = await _fetch_binance(http, credentials)
            positions = normalize_binance_positions(raw)
        elif connection.provider == "BYBIT":
            equity, raw = await _fetch_bybit(http, credentials)
            positions = normalize_bybit_positions(raw)
        else:
            raise ValueError("provider sync adapter not implemented")
    finally:
        if own_client:
            await http.aclose()

    observed_at_ms = int(time.time() * 1000)
    portfolio_id = await _persist_snapshot(
        pool,
        principal=principal,
        connection=connection,
        equity=equity,
        positions=positions,
        observed_at_ms=observed_at_ms,
    )
    return ProviderSyncResult(connection.provider, portfolio_id, len(positions), equity, observed_at_ms)
