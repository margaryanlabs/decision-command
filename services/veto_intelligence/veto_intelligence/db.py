from __future__ import annotations

import json
import os
from datetime import datetime, timezone

import asyncpg

from .models import BookTop, LiquidationEvent, TradeEvent
from .safety import SafetyScore


class VetoStore:
    CRITICAL_POOL_MAX_SIZE = 3
    BACKGROUND_POOL_MAX_SIZE = 1

    def __init__(self, dsn: str | None = None):
        self.dsn = dsn or os.environ.get("VETO_DB_URL", "")
        self.pool: asyncpg.Pool | None = None
        self.background_pool: asyncpg.Pool | None = None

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
        except BaseException:
            await self.pool.close()
            self.pool = None
            raise

    async def close(self):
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
        assert self.pool
        async with self.pool.acquire() as conn:
            await conn.executemany(
                """insert into veto.market_events(venue,symbol,event_type,event_ts,received_ts,price,size,side,value_usd,payload)
                values($1,$2,'trade',$3,$4,$5,$6,$7,$8,'{}'::jsonb)""",
                [
                    (
                        event.venue,event.symbol,event.ts,event.received_ts,event.price,
                        event.size,event.side,event.notional_usd,
                    )
                    for event in events
                ],
            )

    async def write_liquidation(self, event: LiquidationEvent):
        await self.write_liquidations([event])

    async def write_liquidations(self, events: list[LiquidationEvent]):
        if not events:
            return
        assert self.pool
        async with self.pool.acquire() as conn:
            await conn.executemany(
                """insert into veto.liquidation_events(venue,symbol,event_ts,side,price,size,notional_usd,payload)
                values($1,$2,$3,$4,$5,$6,$7,'{}'::jsonb)""",
                [
                    (
                        event.venue,event.symbol,event.ts,event.liquidated_side,
                        event.price,event.size,event.notional_usd,
                    )
                    for event in events
                ],
            )

    async def write_book(self, book: BookTop, metrics: dict[str,float]):
        assert self.pool
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.orderbook_snapshots(venue,symbol,event_ts,best_bid,best_ask,bid_depth_usd_10bps,ask_depth_usd_10bps,imbalance_10bps,spread_bps,microprice,levels)
                values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)""",
                book.venue,book.symbol,book.ts,book.best_bid,book.best_ask,metrics.get('bid_depth_usd_10bps'),metrics.get('ask_depth_usd_10bps'),metrics.get('depth_imbalance'),metrics.get('spread_bps'),metrics.get('microprice'),json.dumps({'bids':book.bids[:20],'asks':book.asks[:20]}),
            )

    async def write_feature_snapshot(self, symbol: str, features: dict[str,float], source_venues: list[str], horizon: str = '1s'):
        assert self.pool
        now = datetime.now(timezone.utc)
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.feature_snapshots(symbol,horizon,event_ts,source_venues,mid_price,return_bps,spread_bps,depth_imbalance,order_flow_imbalance,cvd_usd,microprice_edge_bps,quote_churn_z,liquidity_vacuum_z,liquidation_pressure_z,oi_change_pct,oi_shock_z,funding_z,crowding_score,venue_dislocation_bps,volatility_shock_z,market_integrity_score,features)
                values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb)
                on conflict(symbol,horizon,event_ts) do nothing""",
                symbol,horizon,now,source_venues,features.get('mid'),features.get('return_bps'),features.get('spread_bps'),features.get('depth_imbalance'),features.get('order_flow_imbalance'),features.get('cvd_usd'),features.get('microprice_edge_bps'),features.get('quote_churn_z'),features.get('liquidity_vacuum_z'),features.get('liquidation_pressure_z'),features.get('oi_change_pct'),features.get('oi_shock_z'),features.get('funding_z'),features.get('crowding_score'),features.get('venue_dislocation_bps'),features.get('volatility_shock_z'),features.get('market_integrity_score'),json.dumps(features),
            )

    async def write_safety(self, symbol: str, score: SafetyScore, model_version: str='safety-v0.1'):
        assert self.pool
        now = datetime.now(timezone.utc)
        reasons = json.dumps(score.reasons)
        reevaluate = json.dumps(score.reevaluate_when)
        async with self.pool.acquire() as conn:
            async with conn.transaction():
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
