from __future__ import annotations

from typing import Any

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _age_seconds, _dsn, _iso


CRYPTO_SYMBOLS = {"BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK"}
GOLD_SYMBOLS = {"XAU", "XAUUSD", "GOLD"}
INDEX_SYMBOLS = {"SPX", "NDX", "VIX"}
MACRO_SYMBOLS = {"DXY", "US10Y", "UST10Y", "US2Y", "UST2Y"}


def infer_asset_class(symbol: str) -> str:
    value = symbol.strip().upper().replace("-USD", "").replace("/USD", "")
    if value in CRYPTO_SYMBOLS:
        return "crypto"
    if value in GOLD_SYMBOLS:
        return "gold"
    if value in INDEX_SYMBOLS:
        return "index"
    if value in MACRO_SYMBOLS:
        return "macro"
    return "other"


async def list_supported_markets(*, max_age_seconds: int = 120, limit: int = 50) -> dict[str, Any]:
    """List markets for which VETO currently has observable runtime evidence.

    This tool is intentionally capability discovery, not a recommendation surface.
    Markets are marked fresh/stale from observed timestamps so ChatGPT can avoid
    invoking deeper analysis on unsupported or expired instruments.
    """
    if max_age_seconds < 5 or max_age_seconds > 3600:
        raise ValueError("max_age_seconds must be between 5 and 3600")
    if limit < 1 or limit > 200:
        raise ValueError("limit must be between 1 and 200")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        rows = await conn.fetch(
            """with markets as (
                 select symbol, event_ts as observed_at, 'market_state'::text as capability
                 from public.veto_market_safety_latest
                 union all
                 select symbol, event_ts as observed_at, 'trade_admission'::text as capability
                 from public.veto_trade_admission_latest
               )
               select symbol,
                      max(observed_at) as latest_observed_at,
                      array_agg(distinct capability order by capability) as capabilities
               from markets
               group by symbol
               order by max(observed_at) desc
               limit $1""",
            limit,
        )
    finally:
        await conn.close()

    if not rows:
        raise VetoEvidenceUnavailable("VETO currently has no published market evidence.")

    markets: list[dict[str, Any]] = []
    fresh_count = 0
    for row in rows:
        age = _age_seconds(row["latest_observed_at"])
        fresh = age is not None and age <= max_age_seconds
        if fresh:
            fresh_count += 1
        markets.append(
            {
                "symbol": row["symbol"],
                "asset_class": infer_asset_class(row["symbol"]),
                "capabilities": list(row["capabilities"] or []),
                "latest_observed_at": _iso(row["latest_observed_at"]),
                "age_seconds": None if age is None else round(age, 2),
                "fresh": fresh,
            }
        )

    return {
        "status": "OBSERVED",
        "freshness_boundary_seconds": max_age_seconds,
        "fresh_market_count": fresh_count,
        "market_count": len(markets),
        "markets": markets,
        "boundary": (
            "Capability discovery only. Presence in this list means VETO has published evidence, "
            "not that a trade is recommended or that all evidence families are complete."
        ),
    }
