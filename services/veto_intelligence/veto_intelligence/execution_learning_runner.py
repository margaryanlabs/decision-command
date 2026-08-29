from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import asyncpg

from .execution_learning import (
    ExecutionObservation, segment_key, summarize_execution_segment, size_bucket, hour_bucket,
)


async def recompute_execution_venue_performance(pool:asyncpg.Pool,*,minimum_sample:int=40)->int:
    async with pool.acquire() as conn:
        rows=await conn.fetch(
            """select venue,symbol,side,requested_notional_usd::float,predicted_cost_bps::float,
                      realized_cost_bps::float,fill_ratio::float,adverse_selection_bps::float,
                      market_regime,utc_hour
               from veto.execution_outcomes
               where outcome_scope='VENUE_OBSERVED'
               order by observed_at"""
        )
        buckets:dict[str,list[ExecutionObservation]]={}
        for r in rows:
            obs=ExecutionObservation(
                venue=str(r['venue']),symbol=str(r['symbol']),side=str(r['side']),
                notional_usd=float(r['requested_notional_usd']),predicted_cost_bps=float(r['predicted_cost_bps']),
                realized_cost_bps=float(r['realized_cost_bps']),fill_ratio=float(r['fill_ratio']),
                adverse_selection_bps=float(r['adverse_selection_bps']),market_regime=str(r['market_regime']),
                utc_hour=int(r['utc_hour']),
            )
            buckets.setdefault(segment_key(obs),[]).append(obs)
        updated=0
        for key,sample in buckets.items():
            perf=summarize_execution_segment(key,sample,minimum_sample=minimum_sample)
            first=sample[0]
            await conn.execute(
                """insert into veto.execution_venue_performance(segment_key,venue,symbol,size_bucket,
                     market_regime,hour_bucket,computed_at,n,mean_prediction_error_bps,mean_realized_cost_bps,
                     mean_fill_ratio,mean_adverse_selection_bps,sample_status,methodology_version)
                   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'execution-learning-v1')
                   on conflict(segment_key) do update set computed_at=excluded.computed_at,n=excluded.n,
                     mean_prediction_error_bps=excluded.mean_prediction_error_bps,
                     mean_realized_cost_bps=excluded.mean_realized_cost_bps,mean_fill_ratio=excluded.mean_fill_ratio,
                     mean_adverse_selection_bps=excluded.mean_adverse_selection_bps,sample_status=excluded.sample_status""",
                key,first.venue,first.symbol,size_bucket(first.notional_usd),first.market_regime,
                hour_bucket(first.utc_hour),datetime.now(timezone.utc),perf.n,perf.mean_prediction_error_bps,
                perf.mean_realized_cost_bps,perf.mean_fill_ratio,perf.mean_adverse_selection_bps,perf.sample_status,
            )
            updated+=1
        return updated


async def execution_learning_loop(pool:asyncpg.Pool,*,interval_seconds:int=900)->None:
    while True:
        try: await recompute_execution_venue_performance(pool)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"execution-learning error: {exc}")
        await asyncio.sleep(interval_seconds)
