from __future__ import annotations

import asyncio
import json
import math
import os
from dataclasses import dataclass
from datetime import datetime, timezone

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
from .config import load_config
from .market_storage import RawMarketSink, build_raw_market_sink
from .massive_market_data import MASSIVE_API_BASE, MASSIVE_PROVIDER_ID

MASSIVE_XAU_PROVIDER_SYMBOL = "C:XAUUSD"
MASSIVE_XAU_API_PATH = (
    "/v2/snapshot/locale/global/markets/forex/tickers/" + MASSIVE_XAU_PROVIDER_SYMBOL
)
MASSIVE_XAU_SOURCE_REFERENCE = f"{MASSIVE_API_BASE}{MASSIVE_XAU_API_PATH}"
MASSIVE_XAU_ADAPTER_VERSION = "massive-xau-v1"
MASSIVE_XAU_DEFAULT_POLL_SECONDS = 15.0
MASSIVE_XAU_STALE_AFTER_SECONDS = 120.0
# Dedicated signed BIGINT advisory lease for rolling-deploy collector handoff.
MASSIVE_XAU_ADVISORY_LOCK_ID = 8_703_641_221_947_011_337
_BLOCKING_FLAGS = frozenset(
    {"STALE_EVENT", "FUTURE_TIMESTAMP", "OUT_OF_ORDER", "CROSSED_MARKET"}
)

XAU_INSTRUMENT = CanonicalInstrument(
    canonical_id="XAU-USD:spot",
    asset="XAU",
    quote_currency="USD",
    asset_class=AssetClass.COMMODITY,
    market_type=MarketType.SPOT,
    venue=MASSIVE_PROVIDER_ID,
    provider_symbol=MASSIVE_XAU_PROVIDER_SYMBOL,
    contract_type=ContractType.NONE,
    metadata_version=MASSIVE_XAU_ADAPTER_VERSION,
)


@dataclass(frozen=True, slots=True)
class MassiveXauRuntimeConfig:
    enabled: bool
    api_key: str
    poll_seconds: float


class MassiveXauPayloadError(ValueError):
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


def load_massive_xau_runtime_config(*, raw_store_mode: str) -> MassiveXauRuntimeConfig:
    """Load the independently gated Massive Currencies/XAU collector config.

    XAU activation is deliberately separate from the US stocks/indices Massive
    switch because Gold is delivered through Massive's forex/currencies product.
    """

    enabled = _env_bool("VETO_MASSIVE_XAU_ENABLED", False)
    try:
        poll_seconds = float(
            os.getenv("VETO_MASSIVE_XAU_POLL_SECONDS", str(MASSIVE_XAU_DEFAULT_POLL_SECONDS))
        )
    except ValueError as exc:
        raise RuntimeError("VETO_MASSIVE_XAU_POLL_SECONDS must be numeric") from exc
    if not 5.0 <= poll_seconds <= 300.0:
        raise RuntimeError("VETO_MASSIVE_XAU_POLL_SECONDS must be within 5..300 seconds")

    api_key = (os.getenv("MASSIVE_API_KEY") or "").strip()
    if enabled:
        if not api_key:
            raise RuntimeError("MASSIVE_API_KEY is required when VETO_MASSIVE_XAU_ENABLED=true")
        if not _env_bool("VETO_MASSIVE_XAU_COMMERCIAL_RIGHTS_ACKNOWLEDGED", False):
            raise RuntimeError(
                "VETO_MASSIVE_XAU_COMMERCIAL_RIGHTS_ACKNOWLEDGED=true is required before XAU activation"
            )
        if not _env_bool("VETO_MASSIVE_XAU_REALTIME_ENTITLEMENT_ACKNOWLEDGED", False):
            raise RuntimeError(
                "VETO_MASSIVE_XAU_REALTIME_ENTITLEMENT_ACKNOWLEDGED=true is required before XAU activation"
            )
        if raw_store_mode != "clickhouse":
            raise RuntimeError(
                "Massive XAU market data requires VETO_RAW_STORE_MODE=clickhouse so raw observations "
                "are retained before public projection"
            )

    return MassiveXauRuntimeConfig(
        enabled=enabled,
        api_key=api_key,
        poll_seconds=poll_seconds,
    )


def _positive_finite(value: object, *, field: str) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError) as exc:
        raise MassiveXauPayloadError(f"{field} is missing or non-numeric") from exc
    if not math.isfinite(parsed) or parsed <= 0:
        raise MassiveXauPayloadError(f"{field} must be a positive finite number")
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
        raise MassiveXauPayloadError(f"{field} is missing or invalid") from exc
    if raw <= 0:
        raise MassiveXauPayloadError(f"{field} must be positive")
    if raw >= 10**17:
        seconds = raw / 1_000_000_000
    elif raw >= 10**11:
        seconds = raw / 1_000
    else:
        seconds = raw
    try:
        return datetime.fromtimestamp(seconds, tz=timezone.utc)
    except (OverflowError, OSError, ValueError) as exc:
        raise MassiveXauPayloadError(f"{field} timestamp is outside the supported range") from exc


def _append_day_values(values: dict[str, object], payload: dict[str, object]) -> None:
    day = payload.get("day")
    if isinstance(day, dict):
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
                values[target] = value

    previous = payload.get("prevDay")
    if isinstance(previous, dict):
        previous_close = _optional_finite(previous.get("c"))
        if previous_close is not None:
            values["previous_close"] = previous_close

    change = _optional_finite(payload.get("todaysChange"))
    change_pct = _optional_finite(payload.get("todaysChangePerc"))
    if change is not None:
        values["today_change"] = change
    if change_pct is not None:
        values["today_change_pct"] = change_pct


def normalize_xau_snapshot(
    payload: dict[str, object],
    *,
    normalizer: NormalizationState,
    ingested_at: datetime | None = None,
) -> NormalizedObservation:
    ticker = payload.get("ticker")
    if ticker != MASSIVE_XAU_PROVIDER_SYMBOL:
        raise MassiveXauPayloadError(f"Unexpected XAU ticker {ticker!r}")

    flags: list[str] = []
    quote = payload.get("lastQuote")
    if isinstance(quote, dict) and quote.get("a") is not None and quote.get("b") is not None:
        ask = _positive_finite(quote.get("a"), field="lastQuote.a")
        bid = _positive_finite(quote.get("b"), field="lastQuote.b")
        if ask < bid:
            flags.append("CROSSED_MARKET")
        price = (ask + bid) / 2.0
        observed_at = _provider_timestamp(quote.get("t"), field="lastQuote.t")
        values: dict[str, object] = {
            "price": price,
            "bid": bid,
            "ask": ask,
            "spread": ask - bid,
            "spread_bps": ((ask - bid) / price) * 10_000,
            "price_source": "quote_mid",
            "sequence_contiguous": False,
        }
    else:
        minute = payload.get("min")
        if not isinstance(minute, dict):
            raise MassiveXauPayloadError("Neither lastQuote nor minute XAU snapshot is available")
        price = _positive_finite(minute.get("c"), field="min.c")
        observed_at = _provider_timestamp(minute.get("t"), field="min.t")
        values = {
            "price": price,
            "price_source": "minute_close",
            "sequence_contiguous": False,
        }
        flags.append("MINUTE_AGGREGATE_FALLBACK")

    _append_day_values(values, payload)
    return normalizer.normalize(
        provider=MASSIVE_PROVIDER_ID,
        venue=MASSIVE_PROVIDER_ID,
        instrument=XAU_INSTRUMENT,
        observation_type="market_snapshot",
        provider_timestamp=observed_at,
        ingestion_timestamp=ingested_at,
        values=values,
        raw_reference=(
            f"massive:forex:snapshot:{MASSIVE_XAU_PROVIDER_SYMBOL}:"
            f"{int(observed_at.timestamp() * 1_000)}"
        ),
        raw_payload=payload,
        extra_quality_flags=flags,
    )


class MassiveXauClient:
    def __init__(self, api_key: str, *, client: httpx.AsyncClient | None = None) -> None:
        self.api_key = api_key
        self.client = client

    async def _fetch_payload(self, client: httpx.AsyncClient) -> dict[str, object]:
        response = await client.get(
            MASSIVE_XAU_API_PATH,
            headers={"Authorization": f"Bearer {self.api_key}"},
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict):
            raise MassiveXauPayloadError("Massive XAU response must be a JSON object")
        if str(payload.get("status") or "").upper() not in {"OK", "SUCCESS"}:
            raise MassiveXauPayloadError(
                f"Massive XAU response status={payload.get('status')!r}"
            )
        row = payload.get("ticker")
        if not isinstance(row, dict):
            raise MassiveXauPayloadError("Massive XAU response has no ticker object")
        return row

    async def fetch(
        self,
        *,
        normalizer: NormalizationState,
        ingested_at: datetime | None = None,
    ) -> tuple[NormalizedObservation | None, list[str]]:
        async def perform(
            client: httpx.AsyncClient,
        ) -> tuple[NormalizedObservation | None, list[str]]:
            try:
                payload = await self._fetch_payload(client)
                row = normalize_xau_snapshot(
                    payload,
                    normalizer=normalizer,
                    ingested_at=ingested_at or datetime.now(timezone.utc),
                )
            except (httpx.HTTPError, MassiveXauPayloadError, ValueError) as exc:
                return None, [f"XAU:{type(exc).__name__}:{exc}"]

            blocking = sorted(_BLOCKING_FLAGS.intersection(row.quality_flags))
            issues = [f"XAU:QUALITY:{','.join(blocking)}"] if blocking else []
            return row, issues

        if self.client is not None:
            return await perform(self.client)
        async with httpx.AsyncClient(
            base_url=MASSIVE_API_BASE,
            timeout=10.0,
            headers={"User-Agent": "VETO-Intelligence/0.2"},
        ) as client:
            return await perform(client)


def _projection_metadata(row: NormalizedObservation) -> dict[str, object]:
    return {
        "decision_authority": False,
        "risk_authority": False,
        "execution_authority": False,
        "role": "licensed_gold_market_data_context",
        "canonical_instrument_id": row.instrument.canonical_id,
        "observation_type": row.observation_type,
        "price_source": row.values.get("price_source"),
        "quality_flags": list(row.quality_flags),
        "provider_market": "forex",
        "provider_plan_family": "currencies",
        "provider_symbol": MASSIVE_XAU_PROVIDER_SYMBOL,
        "max_age_seconds": MASSIVE_XAU_STALE_AFTER_SECONDS,
        "raw_storage_required": True,
        "commercial_rights_required": True,
        "realtime_entitlement_required": True,
        "adapter_version": MASSIVE_XAU_ADAPTER_VERSION,
    }


async def publish_xau_once(
    pool: asyncpg.Pool,
    raw_sink: RawMarketSink,
    *,
    api_key: str,
    client: httpx.AsyncClient | None = None,
    normalizer: NormalizationState | None = None,
    ingested_at: datetime | None = None,
) -> tuple[int, list[str]]:
    state = normalizer or NormalizationState(
        stale_after_seconds=MASSIVE_XAU_STALE_AFTER_SECONDS,
        max_clock_skew_seconds=5.0,
    )
    row, issues = await MassiveXauClient(api_key, client=client).fetch(
        normalizer=state,
        ingested_at=ingested_at,
    )
    if row is None:
        return 0, issues

    # Preserve every normalized provider observation in raw storage first.
    await raw_sink.write_observations((row,))

    # A blocking quality condition is auditable in raw history but must never
    # advance the public/latest context used by the application.
    if issues:
        return 0, issues

    price = _positive_finite(row.values.get("price"), field="normalized.price")
    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute(
                """
                insert into public.veto_cross_asset_context_latest (
                    symbol, asset_class, provider, series_id, observed_at,
                    ingested_at, value, unit, frequency, source_reference, metadata
                ) values ('XAU','commodity',$1,$2,$3,$4,$5,'usd_per_troy_ounce','realtime',$6,$7::jsonb)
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
                MASSIVE_PROVIDER_ID,
                MASSIVE_XAU_PROVIDER_SYMBOL,
                row.provider_timestamp,
                row.ingestion_timestamp,
                price,
                MASSIVE_XAU_SOURCE_REFERENCE,
                json.dumps(_projection_metadata(row), separators=(",", ":")),
            )
    return 1, []


async def massive_xau_worker(
    pool: asyncpg.Pool,
    raw_sink: RawMarketSink,
    *,
    config: MassiveXauRuntimeConfig,
) -> None:
    normalizer = NormalizationState(
        stale_after_seconds=MASSIVE_XAU_STALE_AFTER_SECONDS,
        max_clock_skew_seconds=5.0,
    )
    async with httpx.AsyncClient(
        base_url=MASSIVE_API_BASE,
        timeout=10.0,
        headers={"User-Agent": "VETO-Intelligence/0.2"},
    ) as client:
        while True:
            try:
                written, issues = await publish_xau_once(
                    pool,
                    raw_sink,
                    api_key=config.api_key,
                    client=client,
                    normalizer=normalizer,
                )
                state = "LIVE" if written == 1 and not issues else "DEGRADED"
                print(
                    json.dumps(
                        {
                            "pipeline": "licensed_gold_market_data",
                            "provider": MASSIVE_PROVIDER_ID,
                            "symbol": "XAU",
                            "state": state,
                            "written": written,
                            "issues": issues[:10],
                            "decision_authority": False,
                            "risk_authority": False,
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
                            "pipeline": "licensed_gold_market_data",
                            "provider": MASSIVE_PROVIDER_ID,
                            "symbol": "XAU",
                            "state": "DEGRADED",
                            "error": type(exc).__name__,
                            "detail": str(exc),
                            "decision_authority": False,
                            "risk_authority": False,
                            "execution_authority": False,
                        }
                    )
                )
            await asyncio.sleep(config.poll_seconds)


async def run_massive_xau_if_enabled(config: MassiveXauRuntimeConfig) -> None:
    if not config.enabled:
        return

    worker_config = load_config()
    raw_sink = build_raw_market_sink(
        worker_config.raw_store_mode,
        clickhouse_url=worker_config.clickhouse_url,
        clickhouse_database=worker_config.clickhouse_database,
        clickhouse_username=worker_config.clickhouse_username,
        clickhouse_password=worker_config.clickhouse_password,
    )
    pool: asyncpg.Pool | None = None
    lease_conn: asyncpg.Connection | None = None
    acquired = False
    try:
        # This collector owns a distinct raw sink, so it must own that sink's
        # connection lifecycle as well. Never allow public projection without
        # a live raw-history plane.
        await raw_sink.connect()
        pool = await asyncpg.create_pool(
            worker_config.db_url,
            min_size=1,
            max_size=2,
            command_timeout=30,
        )
        lease_conn = await pool.acquire()
        acquired = bool(
            await lease_conn.fetchval(
                "select pg_try_advisory_lock($1::bigint)",
                MASSIVE_XAU_ADVISORY_LOCK_ID,
            )
        )
        if not acquired:
            print(
                json.dumps(
                    {
                        "pipeline": "licensed_gold_market_data",
                        "provider": MASSIVE_PROVIDER_ID,
                        "symbol": "XAU",
                        "state": "STANDBY",
                        "detail": "another deployment owns the XAU collector lease",
                    }
                )
            )
            return

        print(
            "VETO Massive official XAU/USD context enabled; "
            "raw-first lineage active; no decision, risk or execution authority"
        )
        await massive_xau_worker(pool, raw_sink, config=config)
    finally:
        if pool is not None and lease_conn is not None:
            if acquired:
                try:
                    await lease_conn.execute(
                        "select pg_advisory_unlock($1::bigint)",
                        MASSIVE_XAU_ADVISORY_LOCK_ID,
                    )
                except Exception:
                    pass
            await pool.release(lease_conn)
        if pool is not None:
            await pool.close()
        await raw_sink.close()
