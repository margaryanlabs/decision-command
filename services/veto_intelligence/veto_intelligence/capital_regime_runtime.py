from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from dataclasses import replace
from datetime import datetime, timezone
from statistics import mean, pstdev
from typing import Iterable

import asyncpg

from .capital_regime import CapitalRegimeSnapshot, classify_capital_regime
from .db import VetoStore


CAPITAL_REGIME_INTERVAL_SECONDS = 300
CAPITAL_REGIME_MIN_INPUTS = 7
CAPITAL_MACRO_SYMBOLS = (
    "USD_BROAD",
    "US10Y",
    "DFII10",
    "SPX",
    "NASDAQ",
    "VIX",
    "GOLD",
    "FED_BALANCE_SHEET",
)
CAPITAL_CRYPTO_SYMBOLS = ("BTC", "ETH", "SOL")


def standardized_latest_change(values: Iterable[float]) -> float | None:
    """Return a clipped z-like impulse for the most recent level change.

    The last change is standardized against prior changes only, avoiding
    look-ahead leakage from using the target observation in its own baseline.
    """
    series = [float(value) for value in values]
    if len(series) < 5:
        return None
    changes = [series[index] - series[index - 1] for index in range(1, len(series))]
    latest = changes[-1]
    baseline = changes[:-1]
    if len(baseline) < 3:
        return None
    center = mean(baseline)
    dispersion = pstdev(baseline)
    if dispersion <= 1e-12:
        if abs(latest - center) <= 1e-12:
            return 0.0
        return 4.0 if latest > center else -4.0
    return max(-4.0, min(4.0, (latest - center) / dispersion))


def standardized_latest_value(values: Iterable[float]) -> float | None:
    """Standardize the latest already-differenced observation (crypto returns)."""
    series = [float(value) for value in values]
    if len(series) < 8:
        return None
    latest = series[-1]
    baseline = series[:-1]
    center = mean(baseline)
    dispersion = pstdev(baseline)
    if dispersion <= 1e-12:
        if abs(latest - center) <= 1e-12:
            return 0.0
        return 4.0 if latest > center else -4.0
    return max(-4.0, min(4.0, (latest - center) / dispersion))


async def _macro_impulses(
    conn: asyncpg.Connection,
) -> tuple[dict[str, float | None], list[str]]:
    rows = await conn.fetch(
        """with ranked as (
             select symbol,value::float8 value,observed_at,
                    row_number() over(
                      partition by symbol order by observed_at desc
                    ) rn
               from veto.cross_asset_context_history
              where symbol=any($1::text[])
           )
           select symbol,value,observed_at
             from ranked
            where rn<=16
            order by symbol,observed_at""",
        list(CAPITAL_MACRO_SYMBOLS),
    )
    grouped: dict[str, list[tuple[float, datetime]]] = defaultdict(list)
    for row in rows:
        grouped[str(row["symbol"])].append(
            (float(row["value"]), row["observed_at"])
        )
    impulses: dict[str, float | None] = {}
    refs: list[str] = []
    for symbol in CAPITAL_MACRO_SYMBOLS:
        samples = grouped.get(symbol, [])
        impulses[symbol] = standardized_latest_change(value for value, _ in samples)
        if samples:
            refs.append(f"fred:{symbol}:{samples[-1][1].isoformat()}")
    return impulses, refs


async def _crypto_impulses(
    conn: asyncpg.Connection,
) -> tuple[dict[str, float | None], list[str]]:
    rows = await conn.fetch(
        """with ranked as (
             select symbol,return_bps::float8 return_bps,event_ts,
                    row_number() over(
                      partition by symbol order by event_ts desc
                    ) rn
               from veto.feature_snapshots
              where symbol=any($1::text[])
                and return_bps is not null
                and event_ts >= now()-interval '6 hours'
           )
           select symbol,return_bps,event_ts
             from ranked
            where rn<=120
            order by symbol,event_ts""",
        list(CAPITAL_CRYPTO_SYMBOLS),
    )
    grouped: dict[str, list[tuple[float, datetime]]] = defaultdict(list)
    for row in rows:
        grouped[str(row["symbol"]).upper()].append(
            (float(row["return_bps"]), row["event_ts"])
        )
    impulses: dict[str, float | None] = {}
    refs: list[str] = []
    for symbol in CAPITAL_CRYPTO_SYMBOLS:
        samples = grouped.get(symbol, [])
        impulses[symbol] = standardized_latest_value(value for value, _ in samples)
        if samples:
            refs.append(f"feature:{symbol}:{samples[-1][1].isoformat()}")
    return impulses, refs


async def compute_capital_regime_once(
    store: VetoStore,
) -> CapitalRegimeSnapshot | None:
    assert store.background_pool
    async with store.background_pool.acquire() as conn:
        macro, macro_refs = await _macro_impulses(conn)
        crypto, crypto_refs = await _crypto_impulses(conn)

    values: dict[str, float | None] = {
        "btc": crypto.get("BTC"),
        "eth": crypto.get("ETH"),
        "sol": crypto.get("SOL"),
        "gold": macro.get("GOLD"),
        "dxy": macro.get("USD_BROAD"),
        # A positive Treasury-price impulse is approximately a negative yield impulse.
        "treasuries": (
            -macro["US10Y"] if macro.get("US10Y") is not None else None
        ),
        "real_yields": macro.get("DFII10"),
        "nasdaq": macro.get("NASDAQ"),
        "spx": macro.get("SPX"),
        "volatility": macro.get("VIX"),
        "liquidity": macro.get("FED_BALANCE_SHEET"),
        # No production-grade stablecoin exchange-flow feed is wired here yet.
        "stablecoin_exchange_flow": None,
    }
    available = {key: value is not None for key, value in values.items()}
    support = sum(1 for ok in available.values() if ok)
    if support < CAPITAL_REGIME_MIN_INPUTS:
        return None

    observed_at = datetime.now(timezone.utc)
    base = classify_capital_regime(
        values,
        available=available,
        observed_at=observed_at,
    )
    evidence = {
        **base.evidence,
        **{
            f"input_{key}": round(float(value), 4)
            for key, value in values.items()
            if value is not None
        },
        "available_inputs": float(support),
        "required_minimum_inputs": float(CAPITAL_REGIME_MIN_INPUTS),
    }
    snapshot = replace(base, evidence=evidence)
    source_ids = tuple(dict.fromkeys((*crypto_refs, *macro_refs)))

    # Keep the long-lived research history in ClickHouse and a compact truth
    # projection in Postgres. Neither grants decision/execution authority.
    await store.write_capital_regime(snapshot, source_ids)
    async with store.background_pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute(
                """insert into veto.capital_regime_snapshots(
                     observed_at,primary_regime,probabilities,evidence,confidence,
                     source_snapshot_ids,model_version
                   ) values($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7)""",
                snapshot.observed_at,
                snapshot.primary,
                json.dumps(snapshot.probabilities),
                json.dumps(snapshot.evidence),
                snapshot.confidence,
                list(source_ids),
                snapshot.model_version,
            )
            await conn.execute(
                """insert into public.veto_capital_regime_latest(
                     singleton,observed_at,primary_regime,probabilities,evidence,
                     confidence,source_snapshot_ids,model_version,updated_at
                   ) values(true,$1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,now())
                   on conflict(singleton) do update set
                     observed_at=excluded.observed_at,
                     primary_regime=excluded.primary_regime,
                     probabilities=excluded.probabilities,
                     evidence=excluded.evidence,
                     confidence=excluded.confidence,
                     source_snapshot_ids=excluded.source_snapshot_ids,
                     model_version=excluded.model_version,
                     updated_at=now()""",
                snapshot.observed_at,
                snapshot.primary,
                json.dumps(snapshot.probabilities),
                json.dumps(snapshot.evidence),
                snapshot.confidence,
                list(source_ids),
                snapshot.model_version,
            )
    return snapshot


async def capital_regime_loop(
    store: VetoStore,
    *,
    interval_seconds: int = CAPITAL_REGIME_INTERVAL_SECONDS,
) -> None:
    while True:
        try:
            snapshot = await compute_capital_regime_once(store)
            if snapshot is None:
                print(
                    "capital-regime waiting for sufficient macro/crypto history; "
                    f"minimum_inputs={CAPITAL_REGIME_MIN_INPUTS}"
                )
            else:
                print(
                    "capital-regime "
                    f"{snapshot.primary} confidence={snapshot.confidence:.1f} "
                    f"model={snapshot.model_version}"
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"capital-regime error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(max(60, interval_seconds))
