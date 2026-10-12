from __future__ import annotations

import asyncio
import json
import os
from collections import defaultdict
from datetime import datetime, timezone
from urllib.parse import urlsplit, urlunsplit

import asyncpg

from .models import BookTop, LiquidationEvent, TradeEvent
from .market_storage import NullMarketSink, RawMarketSink
from .safety import SafetyScore
from .feature_store import FeatureSnapshot
from .regime import RegimeSnapshot
from .regime_projection import build_regime_projection
from .capital_regime import CapitalRegimeSnapshot


def _transaction_pool_dsn(dsn: str) -> tuple[str, bool]:
    # Supabase Supavisor session mode uses 5432 (or the implicit PostgreSQL
    # default when the port is omitted). The worker does not require session
    # state, so always use transaction mode (6543) for pooler hosts. This keeps
    # the worker's several asyncpg pools from pinning server sessions and
    # exhausting Supavisor checkout capacity.
    try:
        parsed = urlsplit(dsn)
        host = (parsed.hostname or "").lower()
        port = parsed.port
    except ValueError:
        return dsn, False

    if not host.endswith(".pooler.supabase.com"):
        return dsn, False
    if port not in (None, 5432, 6543):
        return dsn, False
    if port == 6543:
        return dsn, True

    # Preserve the raw userinfo so percent-encoded passwords/usernames are not
    # decoded and re-encoded differently.
    userinfo, separator, _ = parsed.netloc.rpartition("@")
    authority = (userinfo + "@") if separator else ""
    runtime_netloc = f"{authority}{parsed.hostname}:6543"
    runtime_dsn = urlunsplit(
        (parsed.scheme, runtime_netloc, parsed.path, parsed.query, parsed.fragment)
    )
    return runtime_dsn, True


class VetoStore:
    # Production score-path writes use Supavisor transaction mode. The old
    # three-connection cap caused live assets to queue behind one another even
    # though PostgreSQL had substantial connection headroom. Twelve matches the
    # bounded eight-asset score fan-out while allowing independent
    # projection/safety/signal writes to overlap across the 10-asset universe.
    CRITICAL_POOL_MAX_SIZE = 12
    BACKGROUND_POOL_MAX_SIZE = 3
    ADMISSION_EDGE_POOL_MAX_SIZE = 1
    CHECKPOINT_WRITE_CONCURRENCY = 2
    CHECKPOINT_INTERVAL_SECONDS = 5
    FEATURE_PROJECTION_INTERVAL_SECONDS = 5
    REGIME_PROJECTION_INTERVAL_SECONDS = 5
    SAFETY_LATEST_INTERVAL_SECONDS = 5
    SAFETY_HISTORY_INTERVAL_SECONDS = 15
    RETENTION_INTERVAL_SECONDS = 3600

    def __init__(self, dsn: str | None = None, *, raw_sink: RawMarketSink | None = None):
        self.dsn = dsn or os.environ.get("VETO_DB_URL", "")
        self.raw_sink = raw_sink or NullMarketSink()
        self.pool: asyncpg.Pool | None = None
        self.background_pool: asyncpg.Pool | None = None
        self.admission_edge_pool: asyncpg.Pool | None = None
        self._checkpoint_last: dict[tuple[str, str, str], datetime] = {}
        self._checkpoint_pending: dict[tuple[str, str, str], tuple[int, datetime]] = {}
        self._checkpoint_slots = asyncio.Semaphore(self.CHECKPOINT_WRITE_CONCURRENCY)
        # Per-feed serialization prevents concurrent ACKs from racing the same
        # pending delta; a failed write must never discard a later batch.
        self._checkpoint_locks: dict[tuple[str, str, str], asyncio.Lock] = defaultdict(asyncio.Lock)
        self._feature_last: dict[str, datetime] = {}
        self._regime_projection_last: dict[str, datetime] = {}
        self._regime_projection_primary: dict[str, str] = {}
        self._safety_latest_last: dict[str, datetime] = {}
        self._safety_history_last: dict[str, datetime] = {}
        self._safety_verdict: dict[str, str] = {}
        self._last_retention: datetime | None = None

    async def connect(self):
        if not self.dsn:
            raise RuntimeError("VETO_DB_URL is required for the Python intelligence worker")
        runtime_dsn, transaction_pooler = _transaction_pool_dsn(self.dsn)
        statement_cache_size = 0 if transaction_pooler else 100
        self.pool = await asyncpg.create_pool(
            runtime_dsn,
            min_size=1,
            max_size=self.CRITICAL_POOL_MAX_SIZE,
            command_timeout=20,
            statement_cache_size=statement_cache_size,
        )
        try:
            self.background_pool = await asyncpg.create_pool(
                runtime_dsn,
                min_size=1,
                max_size=self.BACKGROUND_POOL_MAX_SIZE,
                command_timeout=60,
                statement_cache_size=statement_cache_size,
            )
            # Empirical-edge refresh is latency-sensitive evidence work, but it
            # must never contend with the hot critical write pool. A dedicated
            # single transaction-pooled connection isolates it from the many
            # background loops sharing BACKGROUND_POOL_MAX_SIZE=3.
            self.admission_edge_pool = await asyncpg.create_pool(
                runtime_dsn,
                min_size=1,
                max_size=self.ADMISSION_EDGE_POOL_MAX_SIZE,
                command_timeout=60,
                statement_cache_size=statement_cache_size,
                max_inactive_connection_lifetime=30,
                server_settings={
                    "application_name": "veto-admission-edge",
                    "statement_timeout": "60000",
                    "work_mem": "32MB",
                },
            )
            await self.raw_sink.connect()
        except BaseException:
            if self.admission_edge_pool:
                await self.admission_edge_pool.close()
                self.admission_edge_pool = None
            if self.background_pool:
                await self.background_pool.close()
                self.background_pool = None
            await self.pool.close()
            self.pool = None
            raise

    async def close(self):
        try:
            await self.raw_sink.close()
        finally:
            if self.admission_edge_pool:
                await self.admission_edge_pool.close()
                self.admission_edge_pool = None
            if self.background_pool:
                await self.background_pool.close()
                self.background_pool = None
            if self.pool:
                await self.pool.close()
                self.pool = None

    async def write_trade(self, event: TradeEvent):
        await self.write_trades([event])

    async def write_trades(self, events: list[TradeEvent]):
        if not events:
            return
        try:
            await self.raw_sink.write_trades(events)
        except Exception as exc:
            await self._record_raw_rejections(events, "trades", exc)
            raise
        grouped: dict[tuple[str, str], list[TradeEvent]] = defaultdict(list)
        for event in events:
            grouped[(event.venue, event.symbol)].append(event)
        for (venue, symbol), rows in grouped.items():
            await self._write_checkpoint(
                venue,
                symbol,
                "trades",
                max(row.ts for row in rows),
                len(rows),
            )

    async def write_liquidation(self, event: LiquidationEvent):
        await self.write_liquidations([event])

    async def write_liquidations(self, events: list[LiquidationEvent]):
        if not events:
            return
        try:
            await self.raw_sink.write_liquidations(events)
        except Exception as exc:
            await self._record_raw_rejections(events, "liquidations", exc)
            raise
        grouped: dict[tuple[str, str], list[LiquidationEvent]] = defaultdict(list)
        for event in events:
            grouped[(event.venue, event.symbol)].append(event)
        for (venue, symbol), rows in grouped.items():
            await self._write_checkpoint(
                venue,
                symbol,
                "liquidations",
                max(row.ts for row in rows),
                len(rows),
            )

    async def write_book(self, book: BookTop, metrics: dict[str,float]):
        await self.write_books([(book, metrics)])

    async def write_books(
        self,
        rows: list[tuple[BookTop, dict[str, float]]],
    ) -> None:
        if not rows:
            return
        # One ClickHouse request per coalesced universe snapshot instead of one
        # request per symbol. Raw history is durable before the PostgreSQL
        # checkpoint projection advances. Bound checkpoint fan-out so a 10-asset
        # book flush cannot consume the whole critical pool and starve scoring.
        try:
            await self.raw_sink.write_books(rows)
        except Exception as exc:
            await self._record_raw_rejections(
                [book for book, _ in rows],
                "orderbook",
                exc,
            )
            raise

        async def checkpoint(book: BookTop) -> None:
            async with self._checkpoint_slots:
                await self._write_checkpoint(
                    book.venue,
                    book.symbol,
                    "orderbook",
                    book.ts,
                    1,
                )

        await asyncio.gather(*(checkpoint(book) for book, _ in rows))

    async def write_feature_snapshot(self, symbol: str, features: dict[str,object], source_venues: list[str], horizon: str = '1s'):
        assert self.pool
        now = datetime.now(timezone.utc)
        await self.raw_sink.write_feature_snapshot(symbol, now, features, source_venues, horizon)
        last=self._feature_last.get(symbol)
        if last and (now-last).total_seconds()<self.FEATURE_PROJECTION_INTERVAL_SECONDS:
            return
        compact_features={
            key:features.get(key)
            for key in (
                "data_quality_status",
                "market_decision_state",
                "external_context_coverage",
                "venue_count",
                "excluded_venue_count",
            )
            if key in features
        }
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.feature_snapshots(symbol,horizon,event_ts,source_venues,mid_price,return_bps,realized_vol_bps,spread_bps,depth_imbalance,order_flow_imbalance,cvd_usd,microprice_edge_bps,quote_churn_z,liquidity_vacuum_z,liquidation_pressure_z,oi_change_pct,oi_shock_z,funding_z,crowding_score,venue_dislocation_bps,volatility_shock_z,market_integrity_score,features)
                values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23::jsonb)
                on conflict(symbol,horizon,event_ts) do nothing""",
                symbol,"5s",now,source_venues,features.get('mid'),features.get('return_bps'),features.get('realized_vol_bps'),features.get('spread_bps'),features.get('depth_imbalance'),features.get('order_flow_imbalance'),features.get('cvd_usd'),features.get('microprice_edge_bps'),features.get('quote_churn_z'),features.get('liquidity_vacuum_z'),features.get('liquidation_pressure_z'),features.get('oi_change_pct'),features.get('oi_shock_z'),features.get('funding_z'),features.get('crowding_score'),features.get('venue_dislocation_bps'),features.get('volatility_shock_z'),features.get('market_integrity_score'),json.dumps(compact_features),
            )
        self._feature_last[symbol]=now
        await self._write_checkpoint("veto",symbol,"features",now,1)
        await self._maybe_enforce_retention(now)

    async def write_versioned_intelligence(
        self,
        *,
        features: FeatureSnapshot,
        regime: RegimeSnapshot,
        source_feature_snapshot: str,
    ) -> None:
        # ClickHouse history writes are independent but both are required before
        # the compact regime projection can advance. Keeping this fail-closed
        # boundary while overlapping remote I/O prevents one asset's history
        # latency from delaying the live decision window for the next asset.
        await asyncio.gather(
            self.raw_sink.write_versioned_features(features),
            self.raw_sink.write_regime_snapshot(
                features.instrument_id, regime, source_feature_snapshot
            ),
        )
        await self._write_regime_projection(features, regime, source_feature_snapshot)

    async def _write_regime_projection(
        self,
        features: FeatureSnapshot,
        regime: RegimeSnapshot,
        source_feature_snapshot: str,
    ) -> None:
        assert self.pool
        projection = build_regime_projection(features, regime, source_feature_snapshot)
        key = projection.instrument_id
        previous_primary = self._regime_projection_primary.get(key)
        last = self._regime_projection_last.get(key)
        primary_changed = previous_primary is not None and previous_primary != projection.primary_regime
        if (
            last is not None
            and not primary_changed
            and (projection.observed_at - last).total_seconds() < self.REGIME_PROJECTION_INTERVAL_SECONDS
        ):
            return
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.regime_snapshots(
                       instrument_id,observed_at,primary_regime,confidence,data_quality_score,
                       probabilities,evidence,source_feature_snapshot,feature_schema_version,
                       regime_model_version,projection_version,updated_at)
                   values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,now())
                   on conflict(instrument_id) do update set
                       observed_at=excluded.observed_at,
                       primary_regime=excluded.primary_regime,
                       confidence=excluded.confidence,
                       data_quality_score=excluded.data_quality_score,
                       probabilities=excluded.probabilities,
                       evidence=excluded.evidence,
                       source_feature_snapshot=excluded.source_feature_snapshot,
                       feature_schema_version=excluded.feature_schema_version,
                       regime_model_version=excluded.regime_model_version,
                       projection_version=excluded.projection_version,
                       updated_at=now()
                   where excluded.observed_at >= veto.regime_snapshots.observed_at""",
                projection.instrument_id,
                projection.observed_at,
                projection.primary_regime,
                projection.confidence,
                projection.data_quality_score,
                json.dumps(projection.probabilities),
                json.dumps(projection.evidence),
                projection.source_feature_snapshot,
                projection.feature_schema_version,
                projection.regime_model_version,
                projection.projection_version,
            )
        self._regime_projection_last[key] = projection.observed_at
        self._regime_projection_primary[key] = projection.primary_regime

    async def write_capital_regime(
        self,
        snapshot: CapitalRegimeSnapshot,
        source_snapshot_ids: tuple[str, ...],
    ) -> None:
        await self.raw_sink.write_capital_regime_snapshot(snapshot, source_snapshot_ids)

    async def write_safety(self, symbol: str, score: SafetyScore, model_version: str='safety-v0.1'):
        assert self.pool
        now = datetime.now(timezone.utc)
        previous_verdict=self._safety_verdict.get(symbol)
        state_changed=previous_verdict is not None and previous_verdict!=score.verdict
        latest_last=self._safety_latest_last.get(symbol)
        if latest_last and not state_changed and (now-latest_last).total_seconds()<self.SAFETY_LATEST_INTERVAL_SECONDS:
            return
        history_last=self._safety_history_last.get(symbol)
        history_due=state_changed or history_last is None or (now-history_last).total_seconds()>=self.SAFETY_HISTORY_INTERVAL_SECONDS
        reasons = json.dumps(score.reasons)
        reevaluate = json.dumps(score.reevaluate_when)
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                if history_due:
                    await conn.execute(
                        """insert into veto.market_safety_scores(symbol,event_ts,safety_score,integrity_risk,liquidity_risk,crowding_risk,liquidation_risk,volatility_risk,flow_risk,venue_risk,verdict,reasons,reevaluate_when,model_version)
                        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14)""",
                        symbol,now,score.safety_score,score.integrity_risk,score.liquidity_risk,score.crowding_risk,score.liquidation_risk,score.volatility_risk,score.flow_risk,score.venue_risk,score.verdict,reasons,reevaluate,model_version,
                    )
                await conn.execute(
                    """insert into public.veto_market_safety_latest(symbol,event_ts,safety_score,verdict,integrity_risk,liquidity_risk,crowding_risk,liquidation_risk,volatility_risk,flow_risk,venue_risk,reasons,reevaluate_when,model_version)
                    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14)
                    on conflict(symbol) do update set event_ts=excluded.event_ts,safety_score=excluded.safety_score,verdict=excluded.verdict,integrity_risk=excluded.integrity_risk,liquidity_risk=excluded.liquidity_risk,crowding_risk=excluded.crowding_risk,liquidation_risk=excluded.liquidation_risk,volatility_risk=excluded.volatility_risk,flow_risk=excluded.flow_risk,venue_risk=excluded.venue_risk,reasons=excluded.reasons,reevaluate_when=excluded.reevaluate_when,model_version=excluded.model_version""",
                    symbol,now,score.safety_score,score.verdict,score.integrity_risk,score.liquidity_risk,score.crowding_risk,score.liquidation_risk,score.volatility_risk,score.flow_risk,score.venue_risk,reasons,reevaluate,model_version,
                )
        self._safety_latest_last[symbol]=now
        self._safety_verdict[symbol]=score.verdict
        if history_due:
            self._safety_history_last[symbol]=now

    async def _write_checkpoint(
        self,
        venue: str,
        symbol: str,
        feed: str,
        observed_at: datetime,
        count: int,
    ):
        # Each feed checkpoint and its persisted counters must advance as one
        # ordered ACK. The lock covers in-memory pending values and the DB
        # commit. Different feeds retain independent concurrency.
        key = (venue, symbol, feed)
        async with self._checkpoint_locks[key]:
            await self._write_checkpoint_serial(venue, symbol, feed, observed_at, count)

    async def _write_checkpoint_serial(
        self,
        venue: str,
        symbol: str,
        feed: str,
        observed_at: datetime,
        count: int,
    ):
        assert self.pool
        now=datetime.now(timezone.utc)
        key=(venue,symbol,feed)
        pending_count,pending_ts=self._checkpoint_pending.get(key,(0,observed_at))
        self._checkpoint_pending[key]=(pending_count+count,max(pending_ts,observed_at))
        last=self._checkpoint_last.get(key)
        if last and (now-last).total_seconds()<self.CHECKPOINT_INTERVAL_SECONDS:
            return
        total,latest=self._checkpoint_pending[key]
        # The same durable acknowledgement that advances the checkpoint also
        # advances received/persisted counters. This adds no round-trip to the
        # hot path and makes every successfully acknowledged raw batch
        # reconcilable. Do not clear the pending delta until both writes commit.
        async with self.pool.acquire(timeout=8) as conn:
            async with conn.transaction():
                await conn.execute(
                    """with checkpoint as (
                         insert into veto.ingestion_checkpoints(
                           venue,symbol,feed,observed_at,received_at,events_observed,raw_store_mode
                         ) values($1,$2,$3,$4,$5,$6,$7)
                         on conflict(venue,symbol,feed) do update set
                           observed_at=greatest(
                             veto.ingestion_checkpoints.observed_at,excluded.observed_at
                           ),
                           received_at=excluded.received_at,
                           events_observed=veto.ingestion_checkpoints.events_observed
                             + excluded.events_observed,
                           raw_store_mode=excluded.raw_store_mode
                         returning 1
                       )
                       , counter as (
                         insert into veto.ingestion_runtime_counters(
                           venue,symbol,feed,received_events,persisted_events,
                           first_received_at,last_received_at,last_persisted_at,updated_at
                         ) values($1,$2,$3,$6,$6,$5,$5,$5,now())
                         on conflict(venue,symbol,feed) do update set
                           received_events=veto.ingestion_runtime_counters.received_events
                             + excluded.received_events,
                           persisted_events=veto.ingestion_runtime_counters.persisted_events
                             + excluded.persisted_events,
                           first_received_at=coalesce(
                             veto.ingestion_runtime_counters.first_received_at,
                             excluded.first_received_at
                           ),
                           last_received_at=greatest(
                             veto.ingestion_runtime_counters.last_received_at,
                             excluded.last_received_at
                           ),
                           last_persisted_at=greatest(
                             veto.ingestion_runtime_counters.last_persisted_at,
                             excluded.last_persisted_at
                           ),
                           last_error=null,
                           updated_at=now()
                         returning 1
                       )
                       select 1 from checkpoint cross join counter""",
                    venue,symbol,feed,latest,now,total,self.raw_sink.mode,
                )
        self._checkpoint_pending.pop(key, None)
        self._checkpoint_last[key]=now

    async def _record_raw_rejections(
        self,
        events: list[TradeEvent] | list[LiquidationEvent] | list[BookTop],
        feed: str,
        error: Exception,
    ) -> None:
        """Persist rejected raw batches only on the failure path.

        Successful batches are counted atomically with their existing
        checkpoint. A failed raw write must be visible separately, but a
        telemetry write failure must never conceal the original data-plane
        failure from the collector.
        """
        if not self.pool or not events:
            return
        grouped: dict[tuple[str, str], int] = defaultdict(int)
        for event in events:
            grouped[(event.venue, event.symbol)] += 1
        detail = f"{type(error).__name__}: {error}"[:2_000]
        now = datetime.now(timezone.utc)
        try:
            async with self.pool.acquire() as conn:
                await conn.executemany(
                    """insert into veto.ingestion_runtime_counters(
                         venue,symbol,feed,received_events,rejected_events,
                         first_received_at,last_received_at,last_rejected_at,
                         last_error,updated_at
                       ) values($1,$2,$3,$4,$4,$5,$5,$5,$6,now())
                       on conflict(venue,symbol,feed) do update set
                         received_events=veto.ingestion_runtime_counters.received_events
                           + excluded.received_events,
                         rejected_events=veto.ingestion_runtime_counters.rejected_events
                           + excluded.rejected_events,
                         first_received_at=coalesce(
                           veto.ingestion_runtime_counters.first_received_at,
                           excluded.first_received_at
                         ),
                         last_received_at=greatest(
                           veto.ingestion_runtime_counters.last_received_at,
                           excluded.last_received_at
                         ),
                         last_rejected_at=greatest(
                           veto.ingestion_runtime_counters.last_rejected_at,
                           excluded.last_rejected_at
                         ),
                         last_error=excluded.last_error,
                         updated_at=now()""",
                    [
                        (venue, symbol, feed, count, now, detail)
                        for (venue, symbol), count in grouped.items()
                    ],
                )
        except Exception as telemetry_error:
            print(
                "ingestion counter telemetry error "
                f"[{feed}]: {type(telemetry_error).__name__}: {telemetry_error}"
            )

    async def _maybe_enforce_retention(self, now: datetime):
        assert self.pool
        if self._last_retention and (now-self._last_retention).total_seconds()<self.RETENTION_INTERVAL_SECONDS:
            return
        async with self.pool.acquire() as conn:
            await conn.execute("select veto.enforce_hot_projection_retention()")
        self._last_retention=now