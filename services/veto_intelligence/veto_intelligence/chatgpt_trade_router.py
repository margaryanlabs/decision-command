from __future__ import annotations

from typing import Any, Mapping

import asyncpg

from .chatgpt_private_canonical_pretrade import analyze_authenticated_canonical_pretrade
from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_portfolio_repository import PrivatePortfolioRepository
from .chatgpt_private_readiness import get_private_portfolio_readiness
from .chatgpt_trade import analyze_trade_proposal


TRADE_ROUTER_VERSION = "chatgpt-trade-router-v1"


async def analyze_trade_proposal_routed(
    *,
    symbol: str,
    direction: str,
    entry: float,
    stop: float,
    target: float,
    position_size: float,
    horizon: str = "1h",
    max_age_seconds: int = 30,
    private_pool: asyncpg.Pool | None = None,
    principal: PrivatePrincipal | None = None,
    portfolio_id: str | None = None,
    proposed_signed_notional_usd: float | None = None,
    factor_exposures: Mapping[str, float] | None = None,
) -> dict[str, Any]:
    """Route a trade proposal to private canonical analysis only when auth is ready.

    Absence of a trusted principal never causes private lookup. If authenticated
    portfolio state is unavailable or stale, routing falls back to the existing
    public VETO path rather than inventing private state.
    """
    if principal is None:
        result = await analyze_trade_proposal(
            symbol,
            direction,
            entry,
            stop,
            target,
            position_size,
            horizon=horizon,
            max_age_seconds=max_age_seconds,
        )
        result["routing"] = {
            "mode": "PUBLIC",
            "reason": "No trusted authenticated private principal was present.",
            "version": TRADE_ROUTER_VERSION,
        }
        return result

    if private_pool is None:
        raise ValueError("private_pool is required when a private principal is present")
    if not portfolio_id:
        raise ValueError("portfolio_id is required for authenticated private routing")
    if proposed_signed_notional_usd is None:
        raise ValueError("proposed_signed_notional_usd is required for authenticated private routing")

    readiness = await get_private_portfolio_readiness(
        PrivatePortfolioRepository(private_pool),
        principal=principal,
        portfolio_id=portfolio_id,
        max_age_seconds=max(30, min(max_age_seconds * 4, 600)),
    )
    if readiness.get("private_pretrade_ready") is not True:
        result = await analyze_trade_proposal(
            symbol,
            direction,
            entry,
            stop,
            target,
            position_size,
            horizon=horizon,
            max_age_seconds=max_age_seconds,
        )
        result["routing"] = {
            "mode": "PUBLIC_FALLBACK",
            "reason": readiness.get("status", "PRIVATE_NOT_READY"),
            "private_readiness": readiness,
            "version": TRADE_ROUTER_VERSION,
        }
        return result

    result = await analyze_authenticated_canonical_pretrade(
        private_pool,
        principal=principal,
        portfolio_id=portfolio_id,
        symbol=symbol,
        direction=direction,
        entry=entry,
        stop=stop,
        target=target,
        position_size=position_size,
        proposed_signed_notional_usd=proposed_signed_notional_usd,
        factor_exposures=factor_exposures,
        horizon=horizon,
        max_age_seconds=max_age_seconds,
    )
    result["routing"] = {
        "mode": "AUTHENTICATED_PRIVATE",
        "private_readiness": readiness,
        "version": TRADE_ROUTER_VERSION,
    }
    return result
