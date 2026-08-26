from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone

import asyncpg

from .personal_edge import (
    BehavioralObservation,
    PersonalRiskContext,
    assess_personal_risk,
    behavioral_segment_keys,
    summarize_segment,
)
from .personal_edge_shadow import (
    PERSONAL_EDGE_SHADOW_VERSION,
    PersonalEdgeShadowRun,
    evaluate_shadow_run,
    summarize_shadow_performance,
)


def _context(obs: BehavioralObservation) -> PersonalRiskContext:
    return PersonalRiskContext(
        leverage=obs.leverage,
        planned_risk_pct=obs.planned_risk_pct,
        pretrade_drawdown_pct=obs.pretrade_drawdown_pct,
        prior_win_streak=obs.prior_win_streak,
        prior_loss_streak=obs.prior_loss_streak,
        market_regime=obs.market_regime,
        strategy_tag=obs.strategy_tag,
    )


async def replay_personal_edge_account(
    pool: asyncpg.Pool,
    *,
    user_id: str,
    account_id: str,
    minimum_segment_sample: int = 30,
) -> int:
    async with pool.acquire() as conn:
        rows=await conn.fetch(
            """select observation_id::text,user_id::text,account_id,
                      coalesce(decision_id::text,'') as decision_id,observed_at,
                      strategy_tag,market_regime,leverage::float,planned_risk_pct::float,
                      pretrade_drawdown_pct::float,prior_win_streak,prior_loss_streak,
                      realized_r::float,net_return_bps::float
               from veto.personal_trade_observations
               where user_id=$1::uuid and account_id=$2 and outcome_verified=true
                 and realized_r is not null and net_return_bps is not null
               order by observed_at,observation_id""",
            user_id,account_id,
        )
    history:dict[str,list[BehavioralObservation]]=defaultdict(list)
    created=0
    for row in rows:
        obs=BehavioralObservation(
            user_id=str(row["user_id"]),account_id=str(row["account_id"]),
            decision_id=str(row["decision_id"]),strategy_tag=str(row["strategy_tag"]),
            market_regime=str(row["market_regime"]),leverage=float(row["leverage"]),
            planned_risk_pct=float(row["planned_risk_pct"]),
            pretrade_drawdown_pct=float(row["pretrade_drawdown_pct"]),
            prior_win_streak=int(row["prior_win_streak"]),prior_loss_streak=int(row["prior_loss_streak"]),
            realized_r=float(row["realized_r"]),net_return_bps=float(row["net_return_bps"]),
        )
        ctx=_context(obs)
        keys=behavioral_segment_keys(ctx)
        performance={key:summarize_segment(key,history.get(key,()),minimum_sample=minimum_segment_sample) for key in keys}
        assessment=assess_personal_risk(ctx,performance)
        shadow=evaluate_shadow_run(assessment,realized_r=obs.realized_r,net_return_bps=obs.net_return_bps)
        async with pool.acquire() as conn:
            await conn.execute(
                """insert into veto.personal_edge_shadow_runs(
                    user_id,account_id,decision_id,observation_id,assessed_at,actual_realized_r,
                    actual_return_bps,baseline_action,shadow_action,shadow_state,shadow_confidence,
                    shadow_risk_score,avoided_loss_r,missed_opportunity_r,protected_return_bps,
                    foregone_return_bps,counterfactual_realized_r,counterfactual_return_bps,
                    matched_segments,methodology_version
                   ) values($1::uuid,$2,nullif($3,'')::uuid,$4::uuid,$5,$6,$7,'TAKE',$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19)
                   on conflict(user_id,account_id,observation_id,methodology_version) do update set
                     decision_id=excluded.decision_id,assessed_at=excluded.assessed_at,
                     actual_realized_r=excluded.actual_realized_r,actual_return_bps=excluded.actual_return_bps,
                     shadow_action=excluded.shadow_action,shadow_state=excluded.shadow_state,
                     shadow_confidence=excluded.shadow_confidence,shadow_risk_score=excluded.shadow_risk_score,
                     avoided_loss_r=excluded.avoided_loss_r,missed_opportunity_r=excluded.missed_opportunity_r,
                     protected_return_bps=excluded.protected_return_bps,foregone_return_bps=excluded.foregone_return_bps,
                     counterfactual_realized_r=excluded.counterfactual_realized_r,
                     counterfactual_return_bps=excluded.counterfactual_return_bps,matched_segments=excluded.matched_segments""",
                user_id,account_id,obs.decision_id,str(row["observation_id"]),row["observed_at"],
                shadow.actual_realized_r,shadow.actual_return_bps,shadow.shadow_action,shadow.shadow_state,
                shadow.confidence,shadow.risk_score,shadow.avoided_loss_r,shadow.missed_opportunity_r,
                shadow.protected_return_bps,shadow.foregone_return_bps,shadow.counterfactual_realized_r,
                shadow.counterfactual_return_bps,json.dumps(list(shadow.matched_segments)),PERSONAL_EDGE_SHADOW_VERSION,
            )
        created+=1
        for key in keys:
            history[key].append(obs)
    return created


async def recompute_personal_edge_shadow_performance(pool:asyncpg.Pool)->int:
    async with pool.acquire() as conn:
        accounts=await conn.fetch(
            """select distinct user_id::text,account_id from veto.personal_edge_shadow_runs
               where methodology_version=$1""",PERSONAL_EDGE_SHADOW_VERSION,
        )
    updated=0
    for account in accounts:
        async with pool.acquire() as conn:
            rows=await conn.fetch(
                """select shadow_action,shadow_state,shadow_confidence::float,shadow_risk_score::float,
                          actual_realized_r::float,actual_return_bps::float,counterfactual_realized_r::float,
                          counterfactual_return_bps::float,avoided_loss_r::float,missed_opportunity_r::float,
                          protected_return_bps::float,foregone_return_bps::float,matched_segments
                   from veto.personal_edge_shadow_runs
                   where user_id=$1::uuid and account_id=$2 and methodology_version=$3
                   order by assessed_at,shadow_id""",
                account["user_id"],account["account_id"],PERSONAL_EDGE_SHADOW_VERSION,
            )
        runs=[PersonalEdgeShadowRun(
            shadow_action=str(r["shadow_action"]),shadow_state=str(r["shadow_state"]),
            confidence=float(r["shadow_confidence"]),risk_score=float(r["shadow_risk_score"]),
            actual_realized_r=float(r["actual_realized_r"]),actual_return_bps=float(r["actual_return_bps"]),
            counterfactual_realized_r=float(r["counterfactual_realized_r"]),
            counterfactual_return_bps=float(r["counterfactual_return_bps"]),
            avoided_loss_r=float(r["avoided_loss_r"]),missed_opportunity_r=float(r["missed_opportunity_r"]),
            protected_return_bps=float(r["protected_return_bps"]),foregone_return_bps=float(r["foregone_return_bps"]),
            matched_segments=tuple(r["matched_segments"] or ()),
        ) for r in rows]
        perf=summarize_shadow_performance(runs)
        async with pool.acquire() as conn:
            await conn.execute(
                """insert into veto.personal_edge_shadow_performance(
                    user_id,account_id,computed_at,methodology_version,n,blocked_n,avoided_loss_n,
                    missed_opportunity_n,avoided_loss_r,missed_opportunity_r,actual_total_r,shadow_total_r,
                    actual_mean_r,shadow_mean_r,improvement_r,actual_max_drawdown_r,shadow_max_drawdown_r,
                    drawdown_reduction_r,block_precision,sample_status
                   ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
                   on conflict(user_id,account_id) do update set
                     computed_at=excluded.computed_at,methodology_version=excluded.methodology_version,n=excluded.n,
                     blocked_n=excluded.blocked_n,avoided_loss_n=excluded.avoided_loss_n,
                     missed_opportunity_n=excluded.missed_opportunity_n,avoided_loss_r=excluded.avoided_loss_r,
                     missed_opportunity_r=excluded.missed_opportunity_r,actual_total_r=excluded.actual_total_r,
                     shadow_total_r=excluded.shadow_total_r,actual_mean_r=excluded.actual_mean_r,
                     shadow_mean_r=excluded.shadow_mean_r,improvement_r=excluded.improvement_r,
                     actual_max_drawdown_r=excluded.actual_max_drawdown_r,
                     shadow_max_drawdown_r=excluded.shadow_max_drawdown_r,
                     drawdown_reduction_r=excluded.drawdown_reduction_r,block_precision=excluded.block_precision,
                     sample_status=excluded.sample_status""",
                account["user_id"],account["account_id"],datetime.now(timezone.utc),PERSONAL_EDGE_SHADOW_VERSION,
                perf.n,perf.blocked_n,perf.avoided_loss_n,perf.missed_opportunity_n,perf.avoided_loss_r,
                perf.missed_opportunity_r,perf.actual_total_r,perf.shadow_total_r,perf.actual_mean_r,
                perf.shadow_mean_r,perf.improvement_r,perf.actual_max_drawdown_r,perf.shadow_max_drawdown_r,
                perf.drawdown_reduction_r,perf.block_precision,perf.sample_status,
            )
        updated+=1
    return updated


async def personal_edge_shadow_loop(pool:asyncpg.Pool,*,interval_seconds:int=1800)->None:
    while True:
        try:
            async with pool.acquire() as conn:
                accounts=await conn.fetch(
                    """select distinct user_id::text,account_id from veto.personal_trade_observations
                       where outcome_verified=true and realized_r is not null and net_return_bps is not null"""
                )
            for account in accounts:
                await replay_personal_edge_account(pool,user_id=str(account["user_id"]),account_id=str(account["account_id"]))
            await recompute_personal_edge_shadow_performance(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"personal-edge-shadow error: {exc}")
        await asyncio.sleep(interval_seconds)
