from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import asyncpg

from .personal_edge import (
    BehavioralObservation,
    PersonalRiskContext,
    assess_personal_risk,
    behavioral_segment_keys,
    summarize_segment,
)
from .personal_edge_shadow_runner import (
    recompute_personal_edge_shadow_performance,
    replay_personal_edge_account,
)


async def recompute_personal_edge_segments(pool:asyncpg.Pool,*,minimum_sample:int=30)->int:
    async with pool.acquire() as conn:
        users=await conn.fetch(
            """select distinct user_id,account_id
               from veto.personal_trade_observations
               where outcome_verified=true and realized_r is not null and net_return_bps is not null"""
        )
        updated=0
        for user in users:
            rows=await conn.fetch(
                """select user_id::text,account_id,coalesce(decision_id::text,''),strategy_tag,market_regime,
                          leverage::float,planned_risk_pct::float,pretrade_drawdown_pct::float,
                          prior_win_streak,prior_loss_streak,realized_r::float,net_return_bps::float
                   from veto.personal_trade_observations
                   where user_id=$1 and account_id=$2 and outcome_verified=true
                     and realized_r is not null and net_return_bps is not null
                   order by observed_at""",user["user_id"],user["account_id"],
            )
            observations=[BehavioralObservation(
                user_id=str(r["user_id"]),account_id=str(r["account_id"]),decision_id=str(r["coalesce"]),
                strategy_tag=str(r["strategy_tag"]),market_regime=str(r["market_regime"]),
                leverage=float(r["leverage"]),planned_risk_pct=float(r["planned_risk_pct"]),
                pretrade_drawdown_pct=float(r["pretrade_drawdown_pct"]),prior_win_streak=int(r["prior_win_streak"]),
                prior_loss_streak=int(r["prior_loss_streak"]),realized_r=float(r["realized_r"]),
                net_return_bps=float(r["net_return_bps"]),
            ) for r in rows]
            buckets:dict[str,list[BehavioralObservation]]={}
            for obs in observations:
                ctx=PersonalRiskContext(obs.leverage,obs.planned_risk_pct,obs.pretrade_drawdown_pct,
                    obs.prior_win_streak,obs.prior_loss_streak,obs.market_regime,obs.strategy_tag)
                for key in behavioral_segment_keys(ctx): buckets.setdefault(key,[]).append(obs)
            for key,sample in buckets.items():
                perf=summarize_segment(key,sample,minimum_sample=minimum_sample)
                await conn.execute(
                    """insert into veto.personal_edge_segments(user_id,account_id,segment_key,computed_at,n,
                         win_rate,expectancy_r,mean_return_bps,sample_status,methodology_version)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9,'personal-edge-v1')
                       on conflict(user_id,account_id,segment_key) do update set
                         computed_at=excluded.computed_at,n=excluded.n,win_rate=excluded.win_rate,
                         expectancy_r=excluded.expectancy_r,mean_return_bps=excluded.mean_return_bps,
                         sample_status=excluded.sample_status,methodology_version=excluded.methodology_version""",
                    user["user_id"],user["account_id"],key,datetime.now(timezone.utc),perf.n,
                    perf.win_rate,perf.expectancy_r,perf.mean_return_bps,perf.sample_status,
                )
                updated+=1
    return updated


async def assess_user_context(
    pool:asyncpg.Pool,*,user_id:str,account_id:str,decision_id:str|None,context:PersonalRiskContext,
)->str:
    keys=behavioral_segment_keys(context)
    async with pool.acquire() as conn:
        rows=await conn.fetch(
            """select segment_key,n,win_rate::float,expectancy_r::float,mean_return_bps::float,sample_status
               from veto.personal_edge_segments
               where user_id=$1::uuid and account_id=$2 and segment_key=any($3::text[])""",
            user_id,account_id,list(keys),
        )
        from .personal_edge import BehavioralSegmentPerformance
        perf={str(r["segment_key"]):BehavioralSegmentPerformance(
            str(r["segment_key"]),int(r["n"]),r["win_rate"],r["expectancy_r"],r["mean_return_bps"],str(r["sample_status"])
        ) for r in rows}
        assessment=assess_personal_risk(context,perf)
        await conn.execute(
            """insert into veto.personal_risk_assessments(user_id,account_id,decision_id,state,risk_score,
                 confidence,reasons,matched_segments,enforced,methodology_version)
               values($1::uuid,$2,$3::uuid,$4,$5,$6,$7::jsonb,$8::jsonb,false,'personal-edge-v1')""",
            user_id,account_id,decision_id,assessment.state,assessment.risk_score,assessment.confidence,
            __import__('json').dumps(list(assessment.reasons)),__import__('json').dumps(list(assessment.matched_segments)),
        )
    return assessment.state


async def recompute_personal_edge_shadow(pool:asyncpg.Pool)->int:
    async with pool.acquire() as conn:
        accounts=await conn.fetch(
            """select distinct user_id::text,account_id
               from veto.personal_trade_observations
               where outcome_verified=true and realized_r is not null and net_return_bps is not null"""
        )
    replayed=0
    for account in accounts:
        replayed += await replay_personal_edge_account(
            pool,user_id=str(account["user_id"]),account_id=str(account["account_id"])
        )
    await recompute_personal_edge_shadow_performance(pool)
    return replayed


async def personal_edge_learning_loop(pool:asyncpg.Pool,*,interval_seconds:int=900)->None:
    while True:
        try:
            await recompute_personal_edge_segments(pool)
            await recompute_personal_edge_shadow(pool)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"personal-edge-learning error: {exc}")
        await asyncio.sleep(interval_seconds)
