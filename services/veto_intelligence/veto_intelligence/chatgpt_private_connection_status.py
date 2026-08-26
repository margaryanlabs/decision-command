from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import asyncpg

from .chatgpt_private_portfolio_repository import PrivatePortfolioRepository
from .chatgpt_private_readiness import get_private_portfolio_readiness
from .chatgpt_private_request_auth import principal_from_trusted_headers, private_auth_status
from .chatgpt_service import _dsn


PRIVATE_CONNECTION_STATUS_VERSION = "private-connection-status-v1"


async def get_private_connection_status(
    headers: Mapping[str, str],
    *,
    max_age_seconds: int = 120,
) -> dict[str, Any]:
    """Return safe authenticated portfolio connection/readiness metadata.

    No owner identifiers, tenant identifiers, balances, positions, or account credentials
    are returned. Public callers do not open the private database.
    """
    auth = private_auth_status(headers)
    if auth.get("authenticated") is not True:
        return {
            "status": auth.get("status", "PUBLIC_ONLY"),
            "authenticated": False,
            "portfolio_connected": False,
            "private_pretrade_ready": False,
            "auth": auth,
            "version": PRIVATE_CONNECTION_STATUS_VERSION,
        }

    principal = principal_from_trusted_headers(headers, required=True)
    pool = await asyncpg.create_pool(_dsn(), min_size=1, max_size=2, command_timeout=10)
    try:
        repository = PrivatePortfolioRepository(pool)
        try:
            portfolio_id = await repository.resolve_active_portfolio_id(principal)
        except ValueError as exc:
            return {
                "status": "PORTFOLIO_UNAVAILABLE",
                "authenticated": True,
                "portfolio_connected": False,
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
                "auth": auth,
                "version": PRIVATE_CONNECTION_STATUS_VERSION,
            }
        )
        return readiness
    finally:
        await pool.close()
