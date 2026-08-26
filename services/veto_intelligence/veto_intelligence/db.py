from __future__ import annotations

import json
import os
from collections import defaultdict
from datetime import datetime, timezone

import asyncpg

from .models import BookTop, LiquidationEvent, TradeEvent
from .market_storage import NullMarketSink, RawMarketSink
from .safety import SafetyScore
from .feature_store import FeatureSnapshot
from .regime import RegimeSnapshot
from .capital_regime import CapitalRegimeSnapshot
from .pretrade_evidence_repository import persist_pretrade_evidence_snapshot
from .pretrade_snapshot_builder import (
    PUBLIC_PRETRADE_SNAPSHOT_VERSION,
    admission_context_from_feature_snapshot,
    build_public_pretrade_evidence,
)


class VetoStore:
    CRITICAL_POOL_MAX_SIZE = 3
    BACKGROUND_POOL_MAX_SIZE = 1
    CHECKPOINT_INTERVAL_SECONDS = 5
    FEATURE_PROJECTION_INTERVAL_SECONDS = 5
    SAFETY_LATEST_INTERVAL_SECONDS = 5
    SAFETY_HISTORY_INTERVAL_SECONDS = 15
    RETENTION_INTERVAL_SECONDS = 3600

    def __init__(self, dsn: str | None = None, *, raw_sink: RawMarketSink | None = None):
        self.dsn = dsn or os.environ.get("VETO_DB_URL", "")
        self.raw_sink = raw_sink or NullMarketSink()
        self.pool: asyncpg.Pool | None = None
        self.background_pool: asyncpg.Pool | None = None
        self._checkpoint_last: dict[tuple[str, str, str], datetime] = {}
        self._checkpoint_pending: dict[tuple[str, str, str], tuple[int, datetime]] = {}
        self._feature_last: dict[str, datetime] = {}
        self._safety_latest_last: dict[str, datetime] = {}
        self._safety_history_last: dict[str, datetime] = {}
        self._safety_verdict: dict[str, str] = {}
        self._last_retention: datetime | None = None
        self._chatgpt_snapshot_schema_warned = False

    async def connect(self):
        if not self.dsn:
            raise RuntimeError("VETO_DB_URL is required for the Python intelligence worker")
        self.pool = await asyncpg.create_pool(
            self.dsn,
            min_size=1,
            max_size=self.CRITICAL_POOL_MAX_SIZE,
            command_timeout=20,
        )
        try:
            self.background_pool = await asyncpg.create_pool(
                self.dsn,
                min_size=1,
                max_size=self.BACKGROUND_POOL_MAX_SIZE,
                command_timeout=20,
            )
            await self.raw_sink.connect()
        except BaseException:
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
        await self.raw_sink.write_trades(events)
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
        await self.raw_sink.write_liquidations(events)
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
        await self.raw_sink.write_book(book, metrics)
        await self._write_checkpoint(book.venue, book.symbol, "orderbook", book.ts, 1)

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
                """insert into veto.feature_snapshots(symbol,horizon,event_ts,source_venues,mid_price,return_bps,spread_bps,depth_imbalance,order_flow_imbalance,cvd_usd,microprice_edge_bps,quote_churn_z,liquidity_vacuum_z,liquidation_pressure_z,oi_change_pct,oi_shock_z,funding_z,crowding_score,venue_dislocation_bps,volatility_shock_z,market_integrity_score,features)
                values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb)
                on conflict(symbol,horizon,event_ts) do nothing""",
                symbol,"5s",now,source_venues,features.get('mid'),features.get('return_bps'),features.get('spread_bps'),features.get('depth_imbalance'),features.get('order_flow_imbalance'),features.get('cvd_usd'),features.get('microprice_edge_bps'),features.get('quote_churn_z'),features.get('liquidity_vacuum_z'),features.get('liquidation_pressure_z'),features.get('oi_change_pct'),features.get('oi_shock_z'),features.get('funding_z'),features.get('crowding_score'),features.get('venue_dislocation_bps'),features.get('volatility_shock_z'),features.get('market_integrity_score'),json.dumps(compact_features),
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
        await self.raw_sink.write_versioned_features(features)
        await self.raw_sink.write_regime_snapshot(
            features.instrument_id, regime, source_feature_snapshot
        )
        await self._publish_chatgpt_pretrade_snapshot(
            features=features,
            regime=regime,
            source_feature_snapshot=source_feature_snapshot,
        )

    async def _publish_chatgpt_pretrade_snapshot(
        self,
        *,
        features: FeatureSnapshot,
        regime: RegimeSnapshot,
        source_feature_snapshot: str,
    ) -> None:
        """Project live versioned market evidence into the ChatGPT canonical plane.

        Deployment is migration-safe: if V102 has not reached the database yet,
        the core intelligence worker keeps running and logs one explicit warning.
        No private account or portfolio state is introduced here.
        """
        if not self.pool:
            return
        flat = features.flat()
        admission_context = admission_context_from_feature_snapshot(features)
        source_venues = sorted({
            source
            for row in features.features.values()
            for source in row.source_inputs
            if source
        })
        public_context, evidence = build_public_pretrade_evidence(
            admission_context=admission_context,
            features=flat,
            source_venues=source_venues,
            tactical_actions=(),
            feature_version=features.schema_version,
        )
        symbol = source_feature_snapshot.split(":", 1)[0].strip().upper()
        if not symbol:
            return
        try:
            async with self.pool.acquire() as conn:
                await persist_pretrade_evidence_snapshot(
                    conn,
                    symbol=symbol,
                    instrument_id=features.instrument_id,
                    admission_context=public_context,
                    evidence=evidence,
                    regime=regime,
                    source_feature_snapshot=source_feature_snapshot,
                    model_version=regime.model_version,
                    calculation_version=PUBLIC_PRETRADE_SNAPSHOT_VERSION,
                    observed_at=features.observed_at,
                    ttl_seconds=30,
                )
        except (asyncpg.UndefinedTableError, asyncpg.InvalidSchemaNameError) as exc:
            if not self._chatgpt_snapshot_schema_warned:
                print(f"chatgpt-pretrade snapshot disabled until V102 migration is applied: {exc}")
                self._chatgpt_snapshot_schema_warned = True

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
        assert self.pool
        now=datetime.now(timezone.utc)
        key=(venue,symbol,feed)
        pending_count,pending_ts=self._checkpoint_pending.get(key,(0,observed_at))
        self._checkpoint_pending[key]=(pending_count+count,max(pending_ts,observed_at))
        last=self._checkpoint_last.get(key)
        if last and (now-last).total_seconds()<self.CHECKPOINT_INTERVAL_SECONDS:
            return
        total,latest=self._checkpoint_pending.pop(key)
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.ingestion_checkpoints(venue,symbol,feed,observed_at,received_at,events_observed,raw_store_mode)
                values($1,$2,$3,$4,$5,$6,$7)
                on conflict(venue,symbol,feed) do update set observed_at=greatest(veto.ingestion_checkpoints.observed_at,excluded.observed_at),received_at=excluded.received_at,events_observed=veto.ingestion_checkpoints.events_observed+excluded.events_observed,raw_store_mode=excluded.raw_store_mode""",
                venue,symbol,feed,latest,now,total,self.raw_sink.mode,
            )
        self._checkpoint_last[key]=now

    async def _maybe_enforce_retention(self, now: datetime):
        assert self.pool
        if self._last_retention and (now-self._last_retention).total_seconds()<self.RETENTION_INTERVAL_SECONDS:
            return
        async with self.pool.acquire() as conn:
            await conn.execute("select veto.enforce_hot_projection_retention()")
        self._last_retention=now