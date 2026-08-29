from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
from math import log, sqrt
from typing import Iterable, Sequence

import asyncpg

from .fund_factor_map import normalize_instrument_id
from .portfolio_brain import PortfolioExposure


PORTFOLIO_CORRELATION_VERSION = "portfolio-correlation-v1"
DEFAULT_LOOKBACK_SECONDS = 86_400
DEFAULT_BUCKET_SECONDS = 300
DEFAULT_MINIMUM_RETURN_SAMPLES = 24
DEFAULT_MAX_GAP_BUCKETS = 3
DEFAULT_CACHE_SECONDS = 60


@dataclass(frozen=True, slots=True)
class PriceObservation:
    asset: str
    observed_at: datetime
    mid_price: float


@dataclass(frozen=True, slots=True)
class CorrelationEvidence:
    correlations: dict[tuple[str, str], float]
    sample_counts: dict[tuple[str, str], int]
    assets: tuple[str, ...]
    latest_observed_at: datetime | None
    version: str = PORTFOLIO_CORRELATION_VERSION


_CACHE: dict[tuple[str, ...], tuple[datetime, CorrelationEvidence]] = {}
_CACHE_LOCK = asyncio.Lock()


def _as_utc(value: datetime) -> datetime:
    return value.astimezone(timezone.utc) if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _bucket_epoch(value: datetime, bucket_seconds: int) -> int:
    if bucket_seconds <= 0:
        raise ValueError("bucket_seconds must be positive")
    return int(_as_utc(value).timestamp()) // bucket_seconds * bucket_seconds


def _pearson(xs: Sequence[float], ys: Sequence[float]) -> float | None:
    if len(xs) != len(ys) or len(xs) < 2:
        return None
    mean_x = sum(xs) / len(xs)
    mean_y = sum(ys) / len(ys)
    dx = [value - mean_x for value in xs]
    dy = [value - mean_y for value in ys]
    denom = sqrt(sum(value * value for value in dx) * sum(value * value for value in dy))
    if denom <= 1e-12:
        return None
    value = sum(a * b for a, b in zip(dx, dy)) / denom
    return max(-1.0, min(1.0, value))


def build_empirical_correlations(
    observations: Iterable[PriceObservation],
    *,
    bucket_seconds: int = DEFAULT_BUCKET_SECONDS,
    minimum_return_samples: int = DEFAULT_MINIMUM_RETURN_SAMPLES,
    maximum_gap_buckets: int = DEFAULT_MAX_GAP_BUCKETS,
) -> CorrelationEvidence:
    """Build pairwise Pearson correlations from aligned observed log returns.

    This deliberately refuses to invent a correlation when there is not enough
    aligned price history. Missing pairs remain missing so Portfolio Brain can
    fail closed on correlation coverage. Matrix freshness is the oldest latest
    observation across participating assets, never the freshest constituent.
    """
    if minimum_return_samples < 2:
        raise ValueError("minimum_return_samples must be at least 2")
    if maximum_gap_buckets < 1:
        raise ValueError("maximum_gap_buckets must be at least 1")

    prices: dict[str, dict[int, tuple[datetime, float]]] = {}
    for row in observations:
        asset = normalize_instrument_id(row.asset)
        price = float(row.mid_price)
        if not asset or price <= 0:
            continue
        observed_at = _as_utc(row.observed_at)
        bucket = _bucket_epoch(observed_at, bucket_seconds)
        current = prices.setdefault(asset, {}).get(bucket)
        if current is None or observed_at >= current[0]:
            prices[asset][bucket] = (observed_at, price)

    returns: dict[str, dict[int, float]] = {}
    for asset, series in prices.items():
        ordered = sorted((bucket, value[1]) for bucket, value in series.items())
        asset_returns: dict[int, float] = {}
        previous_bucket: int | None = None
        previous_price: float | None = None
        for bucket, price in ordered:
            if previous_bucket is not None and previous_price is not None:
                gap = (bucket - previous_bucket) // bucket_seconds
                if 1 <= gap <= maximum_gap_buckets and previous_price > 0 and price > 0:
                    asset_returns[bucket] = log(price / previous_price)
            previous_bucket = bucket
            previous_price = price
        returns[asset] = asset_returns

    assets = tuple(sorted(prices))
    constituent_latest = [max(value[0] for value in prices[asset].values()) for asset in assets if prices[asset]]
    latest = min(constituent_latest) if constituent_latest else None
    correlations: dict[tuple[str, str], float] = {}
    sample_counts: dict[tuple[str, str], int] = {}

    for asset in assets:
        self_samples = len(returns.get(asset, {}))
        if self_samples >= minimum_return_samples:
            correlations[(asset, asset)] = 1.0
            sample_counts[(asset, asset)] = self_samples

    for index, left in enumerate(assets):
        left_returns = returns.get(left, {})
        for right in assets[index + 1 :]:
            right_returns = returns.get(right, {})
            common = sorted(set(left_returns).intersection(right_returns))
            if len(common) < minimum_return_samples:
                continue
            xs = [left_returns[key] for key in common]
            ys = [right_returns[key] for key in common]
            corr = _pearson(xs, ys)
            if corr is None:
                continue
            rounded = round(corr, 6)
            correlations[(left, right)] = rounded
            correlations[(right, left)] = rounded
            sample_counts[(left, right)] = len(common)
            sample_counts[(right, left)] = len(common)

    return CorrelationEvidence(correlations, sample_counts, assets, latest)


async def _fetch_price_observations(
    conn: asyncpg.Connection,
    assets: tuple[str, ...],
    *,
    lookback_seconds: int,
) -> list[PriceObservation]:
    if not assets:
        return []
    rows = await conn.fetch(
        """select symbol,event_ts,mid_price::float as mid_price
           from veto.feature_snapshots
           where event_ts >= now() - make_interval(secs => $1)
             and upper(symbol) = any($2::text[])
             and mid_price is not null and mid_price > 0
           order by event_ts""",
        lookback_seconds,
        list(assets),
    )
    output: list[PriceObservation] = []
    for row in rows:
        asset = normalize_instrument_id(str(row["symbol"]))
        output.append(PriceObservation(asset, row["event_ts"], float(row["mid_price"])))
    return output


async def load_empirical_correlations(
    conn: asyncpg.Connection,
    proposed_symbol: str,
    positions: tuple[PortfolioExposure, ...],
    *,
    lookback_seconds: int = DEFAULT_LOOKBACK_SECONDS,
    bucket_seconds: int = DEFAULT_BUCKET_SECONDS,
    minimum_return_samples: int = DEFAULT_MINIMUM_RETURN_SAMPLES,
    cache_seconds: int = DEFAULT_CACHE_SECONDS,
) -> CorrelationEvidence:
    assets = tuple(sorted({
        normalize_instrument_id(proposed_symbol),
        *(normalize_instrument_id(row.asset) for row in positions),
    } - {""}))
    if not positions:
        return CorrelationEvidence({}, {}, assets, None)

    now = datetime.now(timezone.utc)
    async with _CACHE_LOCK:
        cached = _CACHE.get(assets)
        if cached is not None:
            cached_at, evidence = cached
            if (now - cached_at).total_seconds() <= cache_seconds:
                return evidence

    observations = await _fetch_price_observations(conn, assets, lookback_seconds=lookback_seconds)
    evidence = build_empirical_correlations(
        observations,
        bucket_seconds=bucket_seconds,
        minimum_return_samples=minimum_return_samples,
    )
    async with _CACHE_LOCK:
        _CACHE[assets] = (now, evidence)
    return evidence
