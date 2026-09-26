from __future__ import annotations

import asyncio
import json
import re
from datetime import datetime, timezone
from typing import Protocol

import httpx

from .models import BookTop, LiquidationEvent, TradeEvent
from .canonical import NormalizedObservation
from .feature_store import FeatureSnapshot
from .regime import RegimeSnapshot
from .capital_regime import CapitalRegimeSnapshot


class RawMarketSink(Protocol):
    mode: str

    async def connect(self) -> None: ...

    async def close(self) -> None: ...

    async def write_trades(self, events: list[TradeEvent]) -> None: ...

    async def write_liquidations(self, events: list[LiquidationEvent]) -> None: ...

    async def write_book(self, book: BookTop, metrics: dict[str, float]) -> None: ...

    async def write_books(
        self, rows: list[tuple[BookTop, dict[str, float]]]
    ) -> None: ...

    async def write_feature_snapshot(
        self,
        symbol: str,
        event_ts: datetime,
        features: dict[str, object],
        source_venues: list[str],
        horizon: str,
    ) -> None: ...

    async def write_observations(
        self, observations: list[NormalizedObservation]
    ) -> None: ...

    async def write_versioned_features(self, snapshot: FeatureSnapshot) -> None: ...

    async def write_regime_snapshot(
        self, instrument_id: str, snapshot: RegimeSnapshot, source_feature_snapshot: str
    ) -> None: ...

    async def write_capital_regime_snapshot(
        self, snapshot: CapitalRegimeSnapshot, source_snapshot_ids: tuple[str, ...]
    ) -> None: ...


class NullMarketSink:
    """Explicit no-history mode.

    The engine still computes in memory and publishes compact Supabase projections.
    It never silently redirects raw ticks back into Postgres.
    """

    mode = "none"

    async def connect(self) -> None:
        return None

    async def close(self) -> None:
        return None

    async def _flush_derived_now(self, table: str) -> None:
        entries = self._derived_pending.pop(table, [])
        if not entries:
            return
        rows = [
            row
            for entry_rows, _ in entries
            for row in entry_rows
        ]
        futures = [future for _, future in entries]
        try:
            await self._insert_direct(table, rows)
        except BaseException as exc:
            for future in futures:
                if not future.done():
                    future.set_exception(exc)
            raise
        else:
            for future in futures:
                if not future.done():
                    future.set_result(None)

    async def _derived_flush_loop(self, table: str) -> None:
        current = asyncio.current_task()
        try:
            while True:
                # A short client-side coalescing window lets simultaneous score
                # tasks from the 10-asset universe share one durable ClickHouse
                # INSERT per derived table. Every caller still waits for the
                # actual HTTP insert to succeed before its score path advances.
                await asyncio.sleep(0.04)
                await self._flush_derived_now(table)
                if not self._derived_pending.get(table):
                    return
        finally:
            if self._derived_flush_tasks.get(table) is current:
                self._derived_flush_tasks.pop(table, None)
            if (
                not self._closing
                and self._derived_pending.get(table)
                and table not in self._derived_flush_tasks
            ):
                self._derived_flush_tasks[table] = asyncio.create_task(
                    self._derived_flush_loop(table),
                    name=f"clickhouse-derived-{table}",
                )

    async def _batched_derived_insert(
        self,
        table: str,
        rows: list[dict[str, object]],
    ) -> None:
        if not rows:
            return
        if self._closing:
            raise RuntimeError("ClickHouse raw sink is closing.")
        loop = asyncio.get_running_loop()
        future: asyncio.Future[None] = loop.create_future()
        self._derived_pending.setdefault(table, []).append((rows, future))
        task = self._derived_flush_tasks.get(table)
        if task is None or task.done():
            self._derived_flush_tasks[table] = asyncio.create_task(
                self._derived_flush_loop(table),
                name=f"clickhouse-derived-{table}",
            )
        await future

    async def _insert(self, table: str, rows: list[dict[str, object]]) -> None:
        if table in self.BATCHED_DERIVED_TABLES:
            await self._batched_derived_insert(table, rows)
            return
        await self._insert_direct(table, rows)

    async def write_trades(self, events: list[TradeEvent]) -> None:
        return None

    async def write_liquidations(self, events: list[LiquidationEvent]) -> None:
        return None

    async def write_book(self, book: BookTop, metrics: dict[str, float]) -> None:
        return None

    async def write_books(
        self, rows: list[tuple[BookTop, dict[str, float]]]
    ) -> None:
        return None

    async def write_feature_snapshot(
        self,
        symbol: str,
        event_ts: datetime,
        features: dict[str, object],
        source_venues: list[str],
        horizon: str,
    ) -> None:
        return None

    async def write_observations(
        self, observations: list[NormalizedObservation]
    ) -> None:
        return None

    async def write_versioned_features(self, snapshot: FeatureSnapshot) -> None:
        return None

    async def write_regime_snapshot(
        self, instrument_id: str, snapshot: RegimeSnapshot, source_feature_snapshot: str
    ) -> None:
        return None

    async def write_capital_regime_snapshot(
        self, snapshot: CapitalRegimeSnapshot, source_snapshot_ids: tuple[str, ...]
    ) -> None:
        return None


def _timestamp(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    # ClickHouse 24.8 JSONEachRow DateTime64 parser does not accept ISO +00:00 offsets.
    # Emit an explicit UTC wall-clock value matching DateTime64(3, 'UTC').
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]


def _json_safe(value: object) -> object:
    if isinstance(value, datetime):
        return _timestamp(value)
    if isinstance(value, dict):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(item) for item in value]
    return value


class ClickHouseMarketSink:
    mode = "clickhouse"

    # These tables receive many small derived-intelligence writes. ClickHouse
    # async inserts batch compatible requests server-side while wait_for_async_insert=1
    # preserves the existing durability/error boundary: the client is acknowledged
    # only after the buffer has flushed successfully to storage.
    BATCHED_DERIVED_TABLES = frozenset({
        "feature_snapshots",
        "versioned_feature_values",
        "regime_history",
        "capital_regime_history",
    })

    def __init__(
        self,
        endpoint: str,
        database: str,
        username: str,
        password: str,
        *,
        timeout_seconds: float = 10.0,
    ):
        if not endpoint.startswith(("https://", "http://")):
            raise ValueError("ClickHouse endpoint must be HTTP(S).")
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", database):
            raise ValueError("ClickHouse database name is invalid.")
        self.endpoint = endpoint.rstrip("/")
        self.database = database
        self.username = username
        self.password = password
        self.timeout_seconds = timeout_seconds
        self.client: httpx.AsyncClient | None = None
        self._derived_pending: dict[
            str,
            list[tuple[list[dict[str, object]], asyncio.Future[None]]],
        ] = {}
        self._derived_flush_tasks: dict[str, asyncio.Task[None]] = {}
        self._closing = False

    async def connect(self) -> None:
        self._closing = False
        self.client = httpx.AsyncClient(
            timeout=self.timeout_seconds,
            auth=(self.username, self.password),
        )
        try:
            response = await self.client.post(
                self.endpoint,
                params={"database": self.database, "query": "SELECT 1"},
            )
            response.raise_for_status()
        except BaseException:
            await self.client.aclose()
            self.client = None
            raise

    async def close(self) -> None:
        self._closing = True
        tasks = tuple(self._derived_flush_tasks.values())
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        # Defensive final flush if a producer raced with the last scheduled task.
        for table in tuple(self._derived_pending):
            if self._derived_pending.get(table):
                await self._flush_derived_now(table)
        if self.client:
            await self.client.aclose()
            self.client = None

    async def _insert_direct(self, table: str, rows: list[dict[str, object]]) -> None:
        if not rows:
            return
        if not self.client:
            raise RuntimeError("ClickHouse raw sink is not connected.")
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", table):
            raise ValueError("ClickHouse table name is invalid.")
        payload = "\n".join(
            json.dumps(_json_safe(row), separators=(",", ":"), allow_nan=False) for row in rows
        )
        response = await self.client.post(
            self.endpoint,
            params={
                "database": self.database,
                "query": f"INSERT INTO {table} FORMAT JSONEachRow",
            },
            content=payload.encode("utf-8"),
            headers={"Content-Type": "application/x-ndjson"},
        )
        response.raise_for_status()

    async def write_trades(self, events: list[TradeEvent]) -> None:
        await self._insert(
            "raw_trades",
            [
                {
                    "venue": event.venue,
                    "symbol": event.symbol,
                    "event_ts": _timestamp(event.ts),
                    "received_ts": _timestamp(event.received_ts),
                    "price": event.price,
                    "size": event.size,
                    "side": event.side,
                    "notional_usd": event.notional_usd,
                }
                for event in events
            ],
        )

    async def write_liquidations(self, events: list[LiquidationEvent]) -> None:
        await self._insert(
            "raw_liquidations",
            [
                {
                    "venue": event.venue,
                    "symbol": event.symbol,
                    "event_ts": _timestamp(event.ts),
                    "received_ts": _timestamp(event.received_ts),
                    "price": event.price,
                    "size": event.size,
                    "liquidated_side": event.liquidated_side,
                    "notional_usd": event.notional_usd,
                }
                for event in events
            ],
        )

    async def write_book(self, book: BookTop, metrics: dict[str, float]) -> None:
        await self.write_books([(book, metrics)])

    async def write_books(
        self, rows: list[tuple[BookTop, dict[str, float]]]
    ) -> None:
        await self._insert(
            "raw_orderbooks",
            [
                {
                    "venue": book.venue,
                    "symbol": book.symbol,
                    "event_ts": _timestamp(book.ts),
                    "received_ts": _timestamp(book.received_ts),
                    "best_bid": book.best_bid,
                    "best_ask": book.best_ask,
                    "bid_depth_usd_10bps": metrics.get("bid_depth_usd_10bps", 0.0),
                    "ask_depth_usd_10bps": metrics.get("ask_depth_usd_10bps", 0.0),
                    "depth_imbalance": metrics.get("depth_imbalance", 0.0),
                    "spread_bps": metrics.get("spread_bps", 0.0),
                    "microprice": metrics.get("microprice", 0.0),
                    "levels_json": json.dumps(
                        {"bids": book.bids[:20], "asks": book.asks[:20]},
                        separators=(",", ":"),
                    ),
                }
                for book, metrics in rows
            ],
        )

    async def write_feature_snapshot(
        self,
        symbol: str,
        event_ts: datetime,
        features: dict[str, object],
        source_venues: list[str],
        horizon: str,
    ) -> None:
        await self._insert(
            "feature_snapshots",
            [
                {
                    "symbol": symbol,
                    "event_ts": _timestamp(event_ts),
                    "horizon": horizon,
                    "source_venues": source_venues,
                    "mid_price": features.get("mid", 0.0),
                    "data_quality_score": features.get("data_quality_score", 0.0),
                    "market_integrity_score": features.get("market_integrity_score", 0.0),
                    "features_json": json.dumps(
                        _json_safe(features), separators=(",", ":"), allow_nan=False
                    ),
                }
            ],
        )

    async def write_observations(
        self, observations: list[NormalizedObservation]
    ) -> None:
        if not observations:
            return
        await self._insert(
            "raw_observations",
            [
                {
                    "provider": row.provider,
                    "venue": row.venue,
                    "instrument_id": row.instrument.canonical_id,
                    "provider_symbol": row.instrument.provider_symbol,
                    "asset": row.instrument.asset,
                    "quote_currency": row.instrument.quote_currency,
                    "market_type": row.instrument.market_type.value,
                    "observation_type": row.observation_type,
                    "provider_ts": _timestamp(row.provider_timestamp),
                    "ingestion_ts": _timestamp(row.ingestion_timestamp),
                    "sequence_id": "" if row.sequence_id is None else str(row.sequence_id),
                    "fingerprint": row.fingerprint,
                    "raw_reference": row.raw_reference or "",
                    "raw_payload_json": json.dumps(
                        _json_safe(row.raw_payload or {}),
                        separators=(",", ":"),
                        allow_nan=False,
                    ),
                    "schema_version": row.schema_version,
                    "quality_flags": list(row.quality_flags),
                }
                for row in observations
            ],
        )
        await self._insert(
            "normalized_observations",
            [
                {
                    "provider": row.provider,
                    "venue": row.venue,
                    "instrument_id": row.instrument.canonical_id,
                    "observation_type": row.observation_type,
                    "provider_ts": _timestamp(row.provider_timestamp),
                    "ingestion_ts": _timestamp(row.ingestion_timestamp),
                    "sequence_id": "" if row.sequence_id is None else str(row.sequence_id),
                    "fingerprint": row.fingerprint,
                    "values_json": json.dumps(
                        _json_safe(row.values), separators=(",", ":"), allow_nan=False
                    ),
                    "schema_version": row.schema_version,
                    "quality_flags": list(row.quality_flags),
                }
                for row in observations
            ],
        )

    async def write_versioned_features(self, snapshot: FeatureSnapshot) -> None:
        await self._insert(
            "versioned_feature_values",
            [
                {
                    "instrument_id": snapshot.instrument_id,
                    "observed_at": _timestamp(row.observed_at),
                    "feature_name": row.name,
                    "feature_value": float(row.value) if isinstance(row.value, (int, float)) and not isinstance(row.value, bool) else None,
                    "feature_text": str(row.value) if isinstance(row.value, (str, bool)) else None,
                    "lookback": row.lookback,
                    "calculation_version": row.calculation_version,
                    "source_inputs": list(row.source_inputs),
                    "lineage_refs": list(row.lineage_refs),
                    "quality": row.quality,
                    "schema_version": snapshot.schema_version,
                }
                for row in snapshot.features.values()
            ],
        )

    async def write_regime_snapshot(
        self, instrument_id: str, snapshot: RegimeSnapshot, source_feature_snapshot: str
    ) -> None:
        await self._insert(
            "regime_history",
            [{
                "instrument_id": instrument_id,
                "observed_at": _timestamp(snapshot.observed_at),
                "primary_regime": snapshot.primary,
                "probabilities_json": json.dumps(snapshot.probabilities, separators=(",", ":")),
                "evidence_json": json.dumps(snapshot.evidence, separators=(",", ":")),
                "confidence": snapshot.confidence,
                "model_version": snapshot.model_version,
                "source_feature_snapshot": source_feature_snapshot,
            }],
        )

    async def write_capital_regime_snapshot(
        self, snapshot: CapitalRegimeSnapshot, source_snapshot_ids: tuple[str, ...]
    ) -> None:
        await self._insert(
            "capital_regime_history",
            [{
                "observed_at": _timestamp(snapshot.observed_at),
                "primary_regime": snapshot.primary,
                "probabilities_json": json.dumps(snapshot.probabilities, separators=(",", ":")),
                "evidence_json": json.dumps(snapshot.evidence, separators=(",", ":")),
                "confidence": snapshot.confidence,
                "model_version": snapshot.model_version,
                "source_snapshot_ids": list(source_snapshot_ids),
            }],
        )


def build_raw_market_sink(
    mode: str,
    *,
    clickhouse_url: str = "",
    clickhouse_database: str = "default",
    clickhouse_username: str = "default",
    clickhouse_password: str = "",
) -> RawMarketSink:
    if mode == "none":
        return NullMarketSink()
    if mode == "clickhouse":
        return ClickHouseMarketSink(
            clickhouse_url,
            clickhouse_database,
            clickhouse_username,
            clickhouse_password,
        )
    raise ValueError(f"Unsupported raw market store mode: {mode}")
