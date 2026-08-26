from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import asyncpg

from .chatgpt_private_request_auth import principal_from_trusted_headers
from .chatgpt_trade_router import analyze_trade_proposal_routed


REQUEST_TRADE_ROUTER_VERSION = "request-trade-router-v1"


async def analyze_trade_from_trusted_request(
    *,
    headers: Mapping[str, str],
    private_pool: asyncpg.Pool,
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
) -> dict[str, Any]:
    """Gateway-neutral adapter from trusted signed request headers to VETO routing.

    A request without private auth remains on the public path. A valid private
    principal can activate owner-scoped analysis only when portfolio parameters are
    present and readiness checks pass. The principal itself is never sourced from tool
    arguments or prompt text.
    """
    principal = principal_from_trusted_headers(headers)
    result = await analyze_trade_proposal_routed(
        symbol=symbol,
        direction=direction,
        entry=entry,
        stop=stop,
        target=target,
        position_size=position_size,
        horizon=horizon,
        max_age_seconds=max_age_seconds,
        private_pool=private_pool if principal is not None else None,
        principal=principal,
        portfolio_id=portfolio_id,
        proposed_signed_notional_usd=proposed_signed_notional_usd,
        factor_exposures=factor_exposures,
    )
    result.setdefault("routing", {})["request_adapter_version"] = REQUEST_TRADE_ROUTER_VERSION
    return result
