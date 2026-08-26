from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import asyncpg

from .chatgpt_private_portfolio_repository import PrivatePortfolioRepository
from .chatgpt_private_provider_connections import (
    PrivateProviderConnectionRepository,
    connection_public_status,
)
from .chatgpt_private_readiness import get_private_portfolio_readiness
from .chatgpt_private_request_auth import principal_from_trusted_headers, private_auth_status
from .chatgpt_service import _dsn


PRIVATE_CONNECTION_STATUS_VERSION = "private-connection-status-v2"


async def get_private_connection_status(
    headers: Mapping[str, str],
    *,
    max_age_seconds: int = 120,
) -> dict[str, Any]:
    """Return safe authenticated portfolio/provider connection readiness metadata.

    No owner identifiers, tenant identifiers, balances, positions, external account IDs,
    credential references, API secrets, or tokens are returned. Public callers do not
    open the private database.
    """
    auth = private_auth_status(headers)
    if auth.get("authenticated") is not True:
        return {
            "status": auth.get("status", "PUBLIC_ONLY"),
            "authenticated": False,
            "portfolio_connected": False,
            "provider_connections": [],
            "private_pretrade_ready": False,
            "auth": auth,
            "version": PRIVATE_CONNECTION_STATUS_VERSION,
        }

    principal = principal_from_trusted_headers(headers, required=True)
    pool = await asyncpg.create_pool(_dsn(), min_size=1, max_size=2, command_timeout=10)
    try:
        repository = PrivatePortfolioRepository(pool)
        provider_connections: list[dict[str, Any]] = []
        try:
            rows = await PrivateProviderConnectionRepository(pool).list_active(principal)
            provider_connections = [connection_public_status(row) for row in rows]
        except (asyncpg.UndefinedTableError, asyncpg.InvalidSchemaNameError):
            # Migration-safe rollout: private portfolio readiness keeps working even if
            # the provider-connection metadata table has not been deployed yet.
            provider_connections = []

        try:
            portfolio_id = await repository.resolve_active_portfolio_id(principal)
        except ValueError as exc:
            return {
                "status": "PORTFOLIO_UNAVAILABLE",
                "authenticated": True,
                "portfolio_connected": False,
                "provider_connections": provider_connections,
                "provider_connection_count": len(provider_connections),
                "private_pretrade_ready": False,
                "reason": str(exc),
                "auth": auth,
                "version": PRIVATE_CONNECTION_STATUS_VERSION,
            }
        readiness = await get_private_portfolio_readiness(
            repository,
            principal=principal,
            portfolio_id=portfolio_id,
            max_age_seconds=max_age_seconds,
        )
        readiness.update(
            {
                "authenticated": True,
                "provider_connections": provider_connections,
                "provider_connection_count": len(provider_connections),
                "auth": auth,
                "version": PRIVATE_CONNECTION_STATUS_VERSION,
            }
        )
        return readiness
    finally:
        await pool.close()
