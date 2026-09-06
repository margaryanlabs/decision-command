from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

import asyncpg

INSTRUMENT_UNIVERSE_VERSION = "instrument-universe-v1"


@dataclass(frozen=True, slots=True)
class RuntimeInstrument:
    canonical_id: str
    canonical_asset: str
    quote_currency: str
    asset_class: str
    market_type: str
    venue: str
    provider_id: str | None
    provider_symbol: str
    contract_type: str


def _normalize_override(symbols: Iterable[str]) -> tuple[str, ...]:
    return tuple(dict.fromkeys(value.strip().upper() for value in symbols if value.strip()))


async def load_runtime_instruments(
    pool: asyncpg.Pool,
    *,
    venue: str = "bybit",
    market_type: str = "perpetual",
    configured_fallback: Iterable[str] = ("BTC", "ETH", "SOL"),
    maximum: int = 100,
) -> tuple[RuntimeInstrument, ...]:
    """Load the canonical production universe for a transport.

    `veto.instruments` is the source of truth. Configured symbols are only a
    backwards-compatible fallback while a deployment is being migrated.
    """
    if maximum <= 0:
        raise ValueError("maximum must be positive")
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            select canonical_id, canonical_asset, quote_currency, asset_class,
                   market_type, venue, provider_id, provider_symbol, contract_type
              from veto.instruments
             where active = true
               and lower(venue) = lower($1)
               and lower(market_type) = lower($2)
             order by
               case coalesce(metadata->>'universe_tier', '')
                 when 'core' then 0
                 when 'expanded' then 1
                 else 2
               end,
               case asset_class
                 when 'crypto' then 0
                 when 'commodity' then 1
                 when 'equity' then 2
                 when 'macro' then 3
                 when 'fx' then 4
                 when 'rate' then 5
                 else 9
               end,
               canonical_asset,
               provider_symbol
             limit $3
            """,
            venue,
            market_type,
            maximum,
        )
    if rows:
        return tuple(
            RuntimeInstrument(
                canonical_id=str(row["canonical_id"]),
                canonical_asset=str(row["canonical_asset"]).upper(),
                quote_currency=str(row["quote_currency"]).upper(),
                asset_class=str(row["asset_class"]).lower(),
                market_type=str(row["market_type"]).lower(),
                venue=str(row["venue"]).lower(),
                provider_id=str(row["provider_id"]).lower() if row["provider_id"] else None,
                provider_symbol=str(row["provider_symbol"]).upper(),
                contract_type=str(row["contract_type"]).lower(),
            )
            for row in rows
        )

    fallback = _normalize_override(configured_fallback)
    return tuple(
        RuntimeInstrument(
            canonical_id=f"{symbol}-USDT:perpetual",
            canonical_asset=symbol,
            quote_currency="USDT",
            asset_class="crypto",
            market_type="perpetual",
            venue=venue.lower(),
            provider_id=venue.lower(),
            provider_symbol=f"{symbol}USDT",
            contract_type="linear",
        )
        for symbol in fallback[:maximum]
    )


async def load_runtime_symbols(
    pool: asyncpg.Pool,
    *,
    venue: str = "bybit",
    market_type: str = "perpetual",
    configured_fallback: Iterable[str] = ("BTC", "ETH", "SOL"),
    maximum: int = 100,
) -> tuple[str, ...]:
    instruments = await load_runtime_instruments(
        pool,
        venue=venue,
        market_type=market_type,
        configured_fallback=configured_fallback,
        maximum=maximum,
    )
    return tuple(row.canonical_asset for row in instruments)
