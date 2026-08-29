from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import asyncpg

from .chatgpt_private_portfolio_repository import PrivatePortfolioRepository
from .chatgpt_private_request_auth import principal_from_trusted_headers
from .chatgpt_service import _dsn
from .chatgpt_trade_router import analyze_trade_proposal_routed


REQUEST_TRADE_ROUTER_VERSION = "request-trade-router-v2"


async def analyze_trade_from_trusted_request(
    *,
    headers: Mapping[str, str],
    symbol: str,
    direction: str,
    entry: float,
    stop: float,
    target: float,
    position_size: float,
    portfolio_id: str | None = None,
    proposed_signed_notional_usd: float | None = None,
    factor_exposures: Mapping[str, float] | None = None,
    horizon: str = "1h",
    max_age_seconds: int = 30,
    private_pool: asyncpg.Pool | None = None,
) -> dict[str, Any]:
    """Adapter from trusted signed HTTP headers to public/private VETO routing.

    Public requests never open a private database pool. Authenticated requests may use
    an injected pool, or a short-lived pool when called directly from the MCP server.
    If portfolio_id is omitted, the freshest non-revoked owner-scoped portfolio is
    resolved server-side. The caller cannot select another owner or tenant.
    """
    principal = principal_from_trusted_headers(headers)
    if principal is None:
        result = await analyze_trade_proposal_routed(
            symbol=symbol,
            direction=direction,
            entry=entry,
            stop=stop,
            target=target,
            position_size=position_size,
            horizon=horizon,
            max_age_seconds=max_age_seconds,
        )
        result.setdefault("routing", {})["request_adapter_version"] = REQUEST_TRADE_ROUTER_VERSION
        return result

    owned_pool = False
    pool = private_pool
    if pool is None:
        pool = await asyncpg.create_pool(_dsn(), min_size=1, max_size=2, command_timeout=10)
        owned_pool = True

    try:
        repository = PrivatePortfolioRepository(pool)
        resolved_portfolio_id = portfolio_id or await repository.resolve_active_portfolio_id(principal)
        signed_notional = proposed_signed_notional_usd
        notional_source = "EXPLICIT_USD_NOTIONAL"
        if signed_notional is None:
            sign = 1.0 if str(direction).strip().upper() == "LONG" else -1.0
            signed_notional = sign * float(entry) * float(position_size)
            notional_source = "DERIVED_ENTRY_X_POSITION_SIZE"

        result = await analyze_trade_proposal_routed(
            symbol=symbol,
            direction=direction,
            entry=entry,
            stop=stop,
            target=target,
            position_size=position_size,
            horizon=horizon,
            max_age_seconds=max_age_seconds,
            private_pool=pool,
            principal=principal,
            portfolio_id=resolved_portfolio_id,
            proposed_signed_notional_usd=signed_notional,
            factor_exposures=factor_exposures,
        )
        result.setdefault("routing", {}).update(
            {
                "request_adapter_version": REQUEST_TRADE_ROUTER_VERSION,
                "portfolio_selection": "OWNER_SCOPED_ACTIVE" if portfolio_id is None else "OWNER_SCOPED_EXPLICIT_ID",
                "proposed_notional_source": notional_source,
            }
        )
        return result
    finally:
        if owned_pool and pool is not None:
            await pool.close()
