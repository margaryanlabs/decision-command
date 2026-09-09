from __future__ import annotations

import asyncio
import json
import math
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable

import asyncpg
import httpx

from .canonical import (
    AssetClass,
    CanonicalInstrument,
    ContractType,
    MarketType,
    NormalizationState,
    NormalizedObservation,
)
from .market_storage import RawMarketSink

MASSIVE_API_BASE = "https://api.massive.com"
MASSIVE_PROVIDER_ID = "massive"
MASSIVE_MARKET_DATA_VERSION = "massive-market-data-v1"
DEFAULT_POLL_SECONDS = 15.0
INTRADAY_STALE_AFTER_SECONDS = 120.0

_STOCK_SNAPSHOT_PATH = "/v2/snapshot/locale/us/markets/stocks/tickers"
_INDEX_SNAPSHOT_PATH = "/v3/snapshot/indices"
_BLOCKING_QUALITY_FLAGS = frozenset(
    {"STALE_EVENT", "FUTURE_TIMESTAMP", "OUT_OF_ORDER", "NON_REALTIME_PROVIDER_STATE"}
)


@dataclass(frozen=True, slots=True)
class MassiveInstrumentSpec:
    symbol: str
    provider_symbol: str
    public_asset_class: str
    market_type: MarketType
    unit: str

    @property
    def source_reference(self) -> str:
        if self.public_asset_class == "equity":
            return f"{MASSIVE_API_BASE}{_STOCK_SNAPSHOT_PATH}/{self.provider_symbol}"
        return f"{MASSIVE_API_BASE}{_INDEX_SNAPSHOT_PATH}?ticker={self.provider_symbol}"

    def canonical_instrument(self) -> CanonicalInstrument:
        return CanonicalInstrument(
            canonical_id=f"{self.symbol}-USD:{self.market_type.value}",
            asset=self.symbol,
            quote_currency="USD",
            asset_class=(
                AssetClass.INDEX if self.public_asset_class == "index" else AssetClass.EQUITY
            ),
            market_type=self.market_type,
            venue=MASSIVE_PROVIDER_ID,
            provider_symbol=self.provider_symbol,
            contract_type=ContractType.NONE,
            metadata_version=MASSIVE_MARKET_DATA_VERSION,
        )


MASSIVE_INSTRUMENTS: dict[str, MassiveInstrumentSpec] = {
    symbol: MassiveInstrumentSpec(symbol, symbol, "equity", MarketType.SPOT, "usd_per_share")
    for symbol in ("AAPL", "NVDA", "MSFT", "AMZN", "META", "GOOGL", "TSLA")
}
MASSIVE_INSTRUMENTS.update(
    {
        "SPX": MassiveInstrumentSpec("SPX", "I:SPX", "index", MarketType.INDEX, "index_points"),
        "NDX": MassiveInstrumentSpec("NDX", "I:NDX", "index", MarketType.INDEX, "index_points"),
    }
)
DEFAULT_MASSIVE_SYMBOLS = tuple(MASSIVE_INSTRUMENTS)


@dataclass(frozen=True, slots=True)
class MassiveRuntimeConfig:
    enabled: bool
    api_key: str
    symbols: tuple[str, ...]
    poll_seconds: float


class MassivePayloadError(ValueError):
    pass


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    value = raw.strip().lower()
    if value in {"1", "true", "yes", "on"}:
        return True
    if value in {"0", "false", "no", "off"}:
        return False
    raise RuntimeError(f"{name} must be a boolean value")


def load_massive_runtime_config(*, raw_store_mode: str) -> MassiveRuntimeConfig:
    enabled = _env_bool("VETO_MASSIVE_ENABLED", False)
    raw_symbols = os.getenv("VETO_MASSIVE_SYMBOLS", ",".join(DEFAULT_MASSIVE_SYMBOLS))
    symbols = tuple(
        dict.fromkeys(value.strip().upper() for value in raw_symbols.split(",") if value.strip())
    )
    unknown = tuple(sorted(set(symbols) - set(MASSIVE_INSTRUMENTS)))
    if unknown:
        raise RuntimeError(
            "VETO_MASSIVE_SYMBOLS contains unsupported symbols: " + ", ".join(unknown)
        )
    try:
        poll_seconds = float(os.getenv("VETO_MASSIVE_POLL_SECONDS", str(DEFAULT_POLL_SECONDS)))
    except ValueError as exc:
        raise RuntimeError("VETO_MASSIVE_POLL_SECONDS must be numeric") from exc
    if not 5.0 <= poll_seconds <= 300.0:
        raise RuntimeError("VETO_MASSIVE_POLL_SECONDS must be within 5..300 seconds")

    api_key = (os.getenv("MASSIVE_API_KEY") or "").strip()
    if enabled:
        if not symbols:
            raise RuntimeError("VETO_MASSIVE_SYMBOLS must contain at least one supported symbol")
        if not api_key:
            raise RuntimeError("MASSIVE_API_KEY is required when VETO_MASSIVE_ENABLED=true")
        if not _env_bool("VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED", False):
            raise RuntimeError(
                "VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED=true is required before activation"
            )
        if not _env_bool("VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED", False):
            raise RuntimeError(
                "VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED=true is required before activation"
            )
        if raw_store_mode != "clickhouse":
            raise RuntimeError(
                "Massive market data requires VETO_RAW_STORE_MODE=clickhouse so raw observations "
                "are retained before public projection"
            )
    return MassiveRuntimeConfig(
        enabled=enabled,
        api_key=api_key,
        symbols=symbols,
        poll_seconds=poll_seconds,
    )


def _finite_positive(value: object, *, field: str) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError) as exc:
        raise MassivePayloadError(f"{field} is missing or non-numeric") from exc
    if not math.isfinite(parsed) or parsed <= 0:
        raise MassivePayloadError(f"{field} must be a positive finite number")
    return parsed


def _optional_finite(value: object) -> float | None:
    if value is None:
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def _provider_timestamp(value: object, *, field: str) -> datetime:
    try:
        raw = int(value)
    except (TypeError, ValueError) as exc:
        raise MassivePayloadError(f"{field} is missing or invalid") from exc
    if raw <= 0:
        raise MassivePayloadError(f"{field} must be positive")
    if raw >= 10**17:
        seconds = raw / 1_000_000_000
    elif raw >= 10**11:
        seconds = raw / 1_000
    else:
        seconds = raw
    try:
        return datetime.fromtimestamp(seconds, tz=timezone.utc)
    except (OverflowError, OSError, ValueError) as exc:
        raise MassivePayloadError(f"{field} timestamp is outside the supported range") from exc


def _safe_day_values(payload: dict[str, object]) -> dict[str, object]:
    day = payload.get("day")
    if not isinstance(day, dict):
        return {}
    out: dict[str, object] = {}
    for source, target in (
        ("o", "day_open"),
        ("h", "day_high"),
        ("l", "day_low"),
        ("c", "day_close"),
        ("v", "day_volume"),
        ("vw", "day_vwap"),
    ):
        value = _optional_finite(day.get(source))
        if value is not None:
            out[target] = value
    return out


def normalize_stock_snapshot(
    spec: MassiveInstrumentSpec,
    payload: dict[str, object],
    *,
    normalizer: NormalizationState,
    ingested_at: datetime | None = None,
) -> NormalizedObservation:
    ticker = payload.get("ticker")
    if not isinstance(ticker, str) or ticker.upper() != spec.provider_symbol:
        raise MassivePayloadError(f"Unexpected stock ticker {ticker!r}")

    quality_flags: list[str] = []
    last_trade = payload.get("lastTrade")
    if isinstance(last_trade, dict) and last_trade.get("p") is not None:
        price = _finite_positive(last_trade.get("p"), field="lastTrade.p")
        observed_at = _provider_timestamp(last_trade.get("t"), field="lastTrade.t")
        price_source = "last_trade"
        size = _optional_finite(last_trade.get("s"))
    else:
        minute = payload.get("min")
        if not isinstance(minute, dict):
            raise MassivePayloadError("Neither lastTrade nor min snapshot is available")
        price = _finite_positive(minute.get("c"), field="min.c")
        observed_at = _provider_timestamp(minute.get("t"), field="min.t")
        price_source = "minute_close"
        size = None
        quality_flags.append("MINUTE_AGGREGATE_FALLBACK")

    values: dict[str, object] = {
        "price": price,
        "price_source": price_source,
        "sequence_contiguous": False,
        **_safe_day_values(payload),
    }
    if size is not None:
        values["last_trade_size"] = size
    prev_day = payload.get("prevDay")
    if isinstance(prev_day, dict):
        prev_close = _optional_finite(prev_day.get("c"))
        if prev_close is not None:
            values["previous_close"] = prev_close
    change = _optional_finite(payload.get("todaysChange"))
    change_pct = _optional_finite(payload.get("todaysChangePerc"))
    if change is not None:
        values["today_change"] = change
    if change_pct is not None:
        values["today_change_pct"] = change_pct

    return normalizer.normalize(
        provider=MASSIVE_PROVIDER_ID,
        venue=MASSIVE_PROVIDER_ID,
        instrument=spec.canonical_instrument(),
        observation_type="market_snapshot",
        provider_timestamp=observed_at,
        ingestion_timestamp=ingested_at,
        values=values,
        raw_reference=f"massive:stocks:snapshot:{spec.provider_symbol}:{int(observed_at.timestamp() * 1_000)}",
        raw_payload=payload,
        extra_quality_flags=quality_flags,
    )


def normalize_index_snapshot(
    spec: MassiveInstrumentSpec,
    payload: dict[str, object],
    *,
    normalizer: NormalizationState,
    ingested_at: datetime | None = None,
) -> NormalizedObservation:
    ticker = payload.get("ticker")
    if not isinstance(ticker, str) or ticker != spec.provider_symbol:
        raise MassivePayloadError(f"Unexpected index ticker {ticker!r}")
    if payload.get("error"):
        raise MassivePayloadError(
            f"{ticker}: {payload.get('error')} {payload.get('message') or ''}".strip()
        )

    price = _finite_positive(payload.get("value"), field="value")
    observed_at = _provider_timestamp(payload.get("last_updated"), field="last_updated")
    timeframe = str(payload.get("timeframe") or "UNKNOWN").upper()
    quality_flags: list[str] = []
    if timeframe != "REAL-TIME":
        quality_flags.append("NON_REALTIME_PROVIDER_STATE")

    values: dict[str, object] = {
        "price": price,
        "price_source": "index_value",
        "timeframe": timeframe,
        "market_status": str(payload.get("market_status") or "unknown").lower(),
        "sequence_contiguous": False,
    }
    session = payload.get("session")
    if isinstance(session, dict):
        for source, target in (
            ("open", "session_open"),
            ("high", "session_high"),
            ("low", "session_low"),
            ("close", "session_close"),
            ("previous_close", "previous_close"),
            ("change", "today_change"),
            ("change_percent", "today_change_pct"),
        ):
            value = _optional_finite(session.get(source))
            if value is not None:
                values[target] = value

    return normalizer.normalize(
        provider=MASSIVE_PROVIDER_ID,
        venue=MASSIVE_PROVIDER_ID,
        instrument=spec.canonical_instrument(),
        observation_type="market_snapshot",
        provider_timestamp=observed_at,
        ingestion_timestamp=ingested_at,
        values=values,
        raw_reference=f"massive:indices:snapshot:{spec.provider_symbol}:{int(observed_at.timestamp() * 1_000)}",
        raw_payload=payload,
        extra_quality_flags=quality_flags,
    )


class MassiveMarketDataClient:
    def __init__(self, api_key: str, *, client: httpx.AsyncClient | None = None) -> None:
        self.api_key = api_key
        self.client = client

    async def _request(
        self, client: httpx.AsyncClient, path: str, *, params: dict[str, str]
    ) -> dict[str, object]:
        response = await client.get(
            path,
            params=params,
            headers={"Authorization": f"Bearer {self.api_key}"},
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict):
            raise MassivePayloadError("Massive response must be a JSON object")
        if str(payload.get("status") or "").upper() not in {"OK", "SUCCESS"}:
            raise MassivePayloadError(f"Massive response status={payload.get('status')!r}")
        return payload

    async def fetch(
        self,
        specs: Iterable[MassiveInstrumentSpec],
        *,
        normalizer: NormalizationState,
        ingested_at: datetime | None = None,
    ) -> tuple[list[NormalizedObservation], list[str]]:
        requested = tuple(specs)
        equities = tuple(spec for spec in requested if spec.public_asset_class == "equity")
        indices = tuple(spec for spec in requested if spec.public_asset_class == "index")
        observations: list[NormalizedObservation] = []
        issues: list[str] = []
        now = ingested_at or datetime.now(timezone.utc)

        async def perform(client: httpx.AsyncClient) -> None:
            if equities:
                try:
                    payload = await self._request(
                        client,
                        _STOCK_SNAPSHOT_PATH,
                        params={"tickers": ",".join(spec.provider_symbol for spec in equities)},
                    )
                    rows = payload.get("tickers")
                    if not isinstance(rows, list):
                        raise MassivePayloadError("Stock snapshot response has no tickers array")
                    by_ticker = {
                        str(row.get("ticker")): row
                        for row in rows
                        if isinstance(row, dict) and row.get("ticker")
                    }
                    for spec in equities:
                        row = by_ticker.get(spec.provider_symbol)
                        if not isinstance(row, dict):
                            issues.append(f"{spec.symbol}:MISSING_STOCK_SNAPSHOT")
                            continue
                        try:
                            observations.append(
                                normalize_stock_snapshot(
                                    spec, row, normalizer=normalizer, ingested_at=now
                                )
                            )
                        except MassivePayloadError as exc:
                            issues.append(f"{spec.symbol}:{exc}")
                except (httpx.HTTPError, MassivePayloadError, ValueError) as exc:
                    issues.append(f"stocks:{type(exc).__name__}:{exc}")

            if indices:
                try:
                    payload = await self._request(
                        client,
                        _INDEX_SNAPSHOT_PATH,
                        params={"ticker.any_of": ",".join(spec.provider_symbol for spec in indices)},
                    )
                    rows = payload.get("results")
                    if not isinstance(rows, list):
                        raise MassivePayloadError("Index snapshot response has no results array")
                    by_ticker = {
                        str(row.get("ticker")): row
                        for row in rows
                        if isinstance(row, dict) and row.get("ticker")
                    }
                    for spec in indices:
                        row = by_ticker.get(spec.provider_symbol)
                        if not isinstance(row, dict):
                            issues.append(f"{spec.symbol}:MISSING_INDEX_SNAPSHOT")
                            continue
                        try:
                            observations.append(
                                normalize_index_snapshot(
                                    spec, row, normalizer=normalizer, ingested_at=now
                                )
                            )
                        except MassivePayloadError as exc:
                            issues.append(f"{spec.symbol}:{exc}")
                except (httpx.HTTPError, MassivePayloadError, ValueError) as exc:
                    issues.append(f"indices:{type(exc).__name__}:{exc}")

        if self.client is not None:
            await perform(self.client)
        else:
            async with httpx.AsyncClient(
                base_url=MASSIVE_API_BASE,
                timeout=10.0,
                headers={"User-Agent": "VETO-Intelligence/0.2"},
            ) as client:
                await perform(client)

        for observation in observations:
            blocking = sorted(_BLOCKING_QUALITY_FLAGS.intersection(observation.quality_flags))
            if blocking:
                issues.append(
                    f"{observation.instrument.asset}:QUALITY:{','.join(blocking)}"
                )
        return observations, issues


def _projection_metadata(row: NormalizedObservation) -> dict[str, object]:
    return {
        "decision_authority": False,
        "risk_authority": False,
        "execution_authority": False,
        "role": "licensed_market_data_context",
        "canonical_instrument_id": row.instrument.canonical_id,
        "observation_type": row.observation_type,
        "price_source": row.values.get("price_source"),
        "quality_flags": list(row.quality_flags),
        "market_status": row.values.get("market_status"),
        "timeframe": row.values.get("timeframe", "REAL-TIME"),
        "max_age_seconds": INTRADAY_STALE_AFTER_SECONDS,
        "raw_storage_required": True,
        "adapter_version": MASSIVE_MARKET_DATA_VERSION,
    }


async def publish_massive_market_data_once(
    pool: asyncpg.Pool,
    raw_sink: RawMarketSink,
    *,
    api_key: str,
    symbols: Iterable[str],
    client: httpx.AsyncClient | None = None,
    normalizer: NormalizationState | None = None,
) -> tuple[int, list[str]]:
    specs = tuple(MASSIVE_INSTRUMENTS[symbol.upper()] for symbol in symbols)
    state = normalizer or NormalizationState(
        stale_after_seconds=INTRADAY_STALE_AFTER_SECONDS,
        max_clock_skew_seconds=5.0,
    )
    observations, issues = await MassiveMarketDataClient(api_key, client=client).fetch(
        specs, normalizer=state
    )
    if not observations:
        return 0, issues

    await raw_sink.write_observations(observations)
    async with pool.acquire() as conn:
        async with conn.transaction():
            for row in observations:
                spec = MASSIVE_INSTRUMENTS[row.instrument.asset]
                price = _finite_positive(row.values.get("price"), field="normalized.price")
                await conn.execute(
                    """
                    insert into public.veto_cross_asset_context_latest (
                        symbol, asset_class, provider, series_id, observed_at,
                        ingested_at, value, unit, frequency, source_reference, metadata
                    ) values ($1,$2,$3,$4,$5,$6,$7,$8,'realtime',$9,$10::jsonb)
                    on conflict (symbol) do update set
                        asset_class=excluded.asset_class,
                        provider=excluded.provider,
                        series_id=excluded.series_id,
                        observed_at=excluded.observed_at,
                        ingested_at=excluded.ingested_at,
                        value=excluded.value,
                        unit=excluded.unit,
                        frequency=excluded.frequency,
                        source_reference=excluded.source_reference,
                        metadata=excluded.metadata
                    where excluded.observed_at >= public.veto_cross_asset_context_latest.observed_at
                    """,
                    spec.symbol,
                    spec.public_asset_class,
                    MASSIVE_PROVIDER_ID,
                    spec.provider_symbol,
                    row.provider_timestamp,
                    row.ingestion_timestamp,
                    price,
                    spec.unit,
                    spec.source_reference,
                    json.dumps(_projection_metadata(row), separators=(",", ":")),
                )
    return len(observations), issues


async def massive_market_data_worker(
    pool: asyncpg.Pool,
    raw_sink: RawMarketSink,
    *,
    config: MassiveRuntimeConfig,
) -> None:
    normalizer = NormalizationState(
        stale_after_seconds=INTRADAY_STALE_AFTER_SECONDS,
        max_clock_skew_seconds=5.0,
    )
    async with httpx.AsyncClient(
        base_url=MASSIVE_API_BASE,
        timeout=10.0,
        headers={"User-Agent": "VETO-Intelligence/0.2"},
    ) as client:
        while True:
            try:
                written, issues = await publish_massive_market_data_once(
                    pool,
                    raw_sink,
                    api_key=config.api_key,
                    symbols=config.symbols,
                    client=client,
                    normalizer=normalizer,
                )
                state = "LIVE" if written == len(config.symbols) and not issues else "DEGRADED"
                print(
                    json.dumps(
                        {
                            "pipeline": "licensed_market_data",
                            "provider": MASSIVE_PROVIDER_ID,
                            "state": state,
                            "written": written,
                            "requested": len(config.symbols),
                            "issues": issues[:20],
                            "decision_authority": False,
                            "execution_authority": False,
                        }
                    )
                )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(
                    json.dumps(
                        {
                            "pipeline": "licensed_market_data",
                            "provider": MASSIVE_PROVIDER_ID,
                            "state": "DEGRADED",
                            "error": type(exc).__name__,
                            "detail": str(exc),
                            "decision_authority": False,
                            "execution_authority": False,
                        }
                    )
                )
            await asyncio.sleep(config.poll_seconds)
