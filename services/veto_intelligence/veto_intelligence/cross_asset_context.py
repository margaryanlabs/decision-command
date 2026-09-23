from __future__ import annotations

import asyncio
import json
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable

import asyncpg
import httpx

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
    FredContextSeries("EURUSD", "fx", "DEXUSEU", "usd_per_eur"),
    FredContextSeries("USDJPY", "fx", "DEXJPUS", "jpy_per_usd"),
    FredContextSeries("GBPUSD", "fx", "DEXUSUK", "usd_per_gbp"),
    FredContextSeries("WTI", "commodity", "DCOILWTICO", "usd_per_barrel"),
    FredContextSeries("BRENT", "commodity", "DCOILBRENTEU", "usd_per_barrel"),
)


async def _fetch_latest(
    client: httpx.AsyncClient,
    *,
    api_key: str,
    series: FredContextSeries,
) -> tuple[float, datetime] | None:
    response = await client.get(
        FRED_URL,
        params={
            "series_id": series.series_id,
            "api_key": api_key,
            "file_type": "json",
            "sort_order": "desc",
            "limit": 10,
        },
        timeout=10.0,
    )
    response.raise_for_status()
    payload = response.json() or {}
    for row in payload.get("observations") or []:
        raw = row.get("value")
        if raw in (None, "."):
            continue
        try:
            value = float(raw)
            observed_at = datetime.fromisoformat(str(row["date"])).replace(tzinfo=timezone.utc)
        except (KeyError, TypeError, ValueError):
            continue
        return value, observed_at
    return None


async def fetch_fred_cross_asset_context(
    *,
    api_key: str | None = None,
    series: Iterable[FredContextSeries] = FRED_CROSS_ASSET_SERIES,
) -> list[tuple[FredContextSeries, float, datetime]]:
    key = (api_key or os.getenv("VETO_FRED_API_KEY") or "").strip()
    if not key:
        return []
    requested = tuple(series)
    async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
        async def one(spec: FredContextSeries):
            try:
                result = await _fetch_latest(client, api_key=key, series=spec)
            except (httpx.HTTPError, ValueError, TypeError):
                return None
            if result is None:
                return None
            value, observed_at = result
            return spec, value, observed_at

        rows = await asyncio.gather(*(one(spec) for spec in requested))
    return [row for row in rows if row is not None]


async def publish_fred_cross_asset_context_once(pool: asyncpg.Pool) -> int:
    observations = await fetch_fred_cross_asset_context()
    if not observations:
        return 0
    async with pool.acquire() as conn:
        async with conn.transaction():
            for spec, value, observed_at in observations:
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
                    f"https://fred.stlouisfed.org/series/{spec.series_id}",
                    json.dumps({
                        "decision_authority": False,
                        "role": "cross_asset_context",
                        "as_of_semantics": "observation_date",
                    }),
                )
    return len(observations)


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
    while True:
        try:
            async with asyncpg.create_pool(
                dsn,
                min_size=0,
                max_size=1,
                command_timeout=30,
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
