from __future__ import annotations

import asyncio
import json
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable

import asyncpg
import httpx

from .db import _transaction_pool_dsn

FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
CROSS_ASSET_CONTEXT_INTERVAL_SECONDS = 900.0
CROSS_ASSET_CONTEXT_STARTUP_DELAY_SECONDS = 30.0


@dataclass(frozen=True, slots=True)
class FredContextSeries:
    symbol: str
    asset_class: str
    series_id: str
    unit: str
    frequency: str = "daily"


FRED_CROSS_ASSET_SERIES: tuple[FredContextSeries, ...] = (
    FredContextSeries("US2Y", "rates", "DGS2", "percent"),
    FredContextSeries("US10Y", "rates", "DGS10", "percent"),
    FredContextSeries("US30Y", "rates", "DGS30", "percent"),
    FredContextSeries("DFII10", "macro", "DFII10", "percent"),
    FredContextSeries("FEDFUNDS", "macro", "DFF", "percent"),
    FredContextSeries("USD_BROAD", "macro", "DTWEXBGS", "index"),
    FredContextSeries("SPX", "index", "SP500", "index_points"),
    FredContextSeries("NASDAQ", "index", "NASDAQCOM", "index_points"),
    FredContextSeries("VIX", "index", "VIXCLS", "index_points"),
    FredContextSeries("GOLD", "commodity", "GOLDAMGBD228NLBM", "usd_per_troy_ounce"),
    FredContextSeries("FED_BALANCE_SHEET", "macro", "WALCL", "millions_usd", "weekly"),
    FredContextSeries("EURUSD", "fx", "DEXUSEU", "usd_per_eur"),
    FredContextSeries("USDJPY", "fx", "DEXJPUS", "jpy_per_usd"),
    FredContextSeries("GBPUSD", "fx", "DEXUSUK", "usd_per_gbp"),
    FredContextSeries("WTI", "commodity", "DCOILWTICO", "usd_per_barrel"),
    FredContextSeries("BRENT", "commodity", "DCOILBRENTEU", "usd_per_barrel"),
)


async def _fetch_recent(
    client: httpx.AsyncClient,
    *,
    api_key: str,
    series: FredContextSeries,
    limit: int = 16,
) -> list[tuple[float, datetime]]:
    response = await client.get(
        FRED_URL,
        params={
            "series_id": series.series_id,
            "api_key": api_key,
            "file_type": "json",
            "sort_order": "desc",
            "limit": max(2, limit),
        },
        timeout=10.0,
    )
    response.raise_for_status()
    payload = response.json() or {}
    rows: list[tuple[float, datetime]] = []
    for row in payload.get("observations") or []:
        raw = row.get("value")
        if raw in (None, "."):
            continue
        try:
            value = float(raw)
            observed_at = datetime.fromisoformat(str(row["date"])).replace(tzinfo=timezone.utc)
        except (KeyError, TypeError, ValueError):
            continue
        rows.append((value, observed_at))
    return rows


async def fetch_fred_cross_asset_history(
    *,
    api_key: str | None = None,
    series: Iterable[FredContextSeries] = FRED_CROSS_ASSET_SERIES,
    limit: int = 16,
) -> list[tuple[FredContextSeries, list[tuple[float, datetime]]]]:
    key = (api_key or os.getenv("VETO_FRED_API_KEY") or "").strip()
    if not key:
        return []
    requested = tuple(series)
    async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
        async def one(spec: FredContextSeries):
            try:
                rows = await _fetch_recent(
                    client,
                    api_key=key,
                    series=spec,
                    limit=limit,
                )
            except (httpx.HTTPError, ValueError, TypeError):
                return None
            return (spec, rows) if rows else None

        rows = await asyncio.gather(*(one(spec) for spec in requested))
    return [row for row in rows if row is not None]


async def fetch_fred_cross_asset_context(
    *,
    api_key: str | None = None,
    series: Iterable[FredContextSeries] = FRED_CROSS_ASSET_SERIES,
) -> list[tuple[FredContextSeries, float, datetime]]:
    history = await fetch_fred_cross_asset_history(
        api_key=api_key,
        series=series,
        limit=16,
    )
    return [
        (spec, rows[0][0], rows[0][1])
        for spec, rows in history
        if rows
    ]


async def publish_fred_cross_asset_context_once(pool: asyncpg.Pool) -> int:
    history = await fetch_fred_cross_asset_history(limit=16)
    if not history:
        return 0
    async with pool.acquire() as conn:
        async with conn.transaction():
            for spec, rows in history:
                source_reference = f"https://fred.stlouisfed.org/series/{spec.series_id}"
                metadata = json.dumps({
                    "decision_authority": False,
                    "role": "cross_asset_context",
                    "as_of_semantics": "observation_date",
                })
                for value, observed_at in rows:
                    await conn.execute(
                        """insert into veto.cross_asset_context_history(
                             symbol,asset_class,provider,series_id,observed_at,
                             ingested_at,value,unit,frequency,source_reference,metadata
                           ) values($1,$2,'fred',$3,$4,now(),$5,$6,$7,$8,$9::jsonb)
                           on conflict(symbol,observed_at) do update set
                             value=excluded.value,
                             ingested_at=excluded.ingested_at,
                             metadata=excluded.metadata""",
                        spec.symbol,
                        spec.asset_class,
                        spec.series_id,
                        observed_at,
                        value,
                        spec.unit,
                        spec.frequency,
                        source_reference,
                        metadata,
                    )
                value, observed_at = rows[0]
                await conn.execute(
                    """
                    insert into public.veto_cross_asset_context_latest (
                        symbol, asset_class, provider, series_id, observed_at,
                        ingested_at, value, unit, frequency, source_reference, metadata
                    ) values ($1, $2, 'fred', $3, $4, now(), $5, $6, $7, $8, $9::jsonb)
                    on conflict (symbol) do update set
                        asset_class = excluded.asset_class,
                        provider = excluded.provider,
                        series_id = excluded.series_id,
                        observed_at = excluded.observed_at,
                        ingested_at = excluded.ingested_at,
                        value = excluded.value,
                        unit = excluded.unit,
                        frequency = excluded.frequency,
                        source_reference = excluded.source_reference,
                        metadata = excluded.metadata
                    """,
                    spec.symbol,
                    spec.asset_class,
                    spec.series_id,
                    observed_at,
                    value,
                    spec.unit,
                    spec.frequency,
                    source_reference,
                    metadata,
                )
    return len(history)


async def cross_asset_context_worker(
    dsn: str,
    *,
    interval_seconds: float = CROSS_ASSET_CONTEXT_INTERVAL_SECONDS,
    startup_delay_seconds: float = CROSS_ASSET_CONTEXT_STARTUP_DELAY_SECONDS,
) -> None:
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
    runtime_dsn, transaction_pooler = _transaction_pool_dsn(dsn)
    while True:
        try:
            async with asyncpg.create_pool(
                runtime_dsn,
                min_size=0,
                max_size=1,
                command_timeout=30,
                statement_cache_size=0 if transaction_pooler else 100,
                max_inactive_connection_lifetime=60,
                server_settings={"application_name": "veto-cross-asset-context"},
            ) as pool:
                written = await publish_fred_cross_asset_context_once(pool)
            print(json.dumps({
                "pipeline": "cross_asset_context",
                "state": "LIVE" if written else "DEGRADED",
                "provider": "fred",
                "written": written,
                "decision_authority": False,
            }))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(json.dumps({
                "pipeline": "cross_asset_context",
                "state": "DEGRADED",
                "provider": "fred",
                "error": type(exc).__name__,
                "detail": str(exc),
                "decision_authority": False,
            }))
        await asyncio.sleep(interval_seconds)
