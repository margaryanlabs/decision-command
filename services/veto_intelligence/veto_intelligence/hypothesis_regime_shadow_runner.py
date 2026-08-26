from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import asyncpg

from .hypothesis_memory import HYPOTHESIS_MEMORY_VERSION,HypothesisOutcomeAssociation,summarize_hypothesis_performance
from .hypothesis_prior_governance import evaluate_prior_promotion
from .hypothesis_shadow import HYPOTHESIS_SHADOW_VERSION,compare_shadow
from .intelligence_clickhouse import ClickHouseIntelligenceReader


async def tag_assessment_regimes(pool:asyncpg.Pool,reader:ClickHouseIntelligenceReader,*,limit:int=100)->int:
    async with pool.acquire() as conn:
        rows=await conn.fetch(
            """select a.assessment_id::text,a.generated_at,m.target
               from veto.intelligence_assessments a
               join veto.intelligence_missions m on m.mission_id=a.mission_id
               where a.market_regime is null and upper(m.target) in ('BTC','ETH','SOL')
               order by a.generated_at limit $1""",limit,
        )
    tagged=0
    for row in rows:
        try:
            regime=await reader.regime_at(str(row["target"]),observed_at=row["generated_at"])
        except Exception as exc:
            print(f"fio-regime tag degraded {row['target']}: {exc}")
            continue
        if regime.primary_regime is None:
            continue
        async with pool.acquire() as conn:
            await conn.execute(
                """update veto.intelligence_assessments
                   set market_regime=$2,regime_confidence=$3,regime_model_version=$4
                   where assessment_id=$1::uuid and market_regime is null""",
                row["assessment_id"],regime.primary_regime,regime.confidence,regime.model_version,
            )
        tagged+=1
    async with pool.acquire() as conn:
        await conn.execute(
            """update veto.intelligence_hypothesis_outcomes ho
               set market_regime=a.market_regime,target=m.target
               from veto.intelligence_assessments a
               join veto.intelligence_missions m on m.mission_id=a.mission_id
               where ho.assessment_id=a.assessment_id
                 and a.market_regime is not null
                 and (ho.market_regime is null or ho.target is null)"""
        )
    return tagged


async def recompute_regime_hypothesis_performance(pool:asyncpg.Pool,*,minimum_sample:int=30)->int:
    async with pool.acquire() as conn:
        groups=await conn.fetch(
            """select h.statement,m.target,ho.market_regime,
                      min(h.prior)::float as prior,
                      array_agg(jsonb_build_object(
                        'hypothesis_id',ho.hypothesis_id::text,'status',ho.hypothesis_status,
                        'posterior_score',ho.posterior_score,'coverage',ho.hypothesis_coverage,
                        'outcome',ho.intelligence_outcome_classification,'materiality',ho.materiality,
                        'label',ho.association_label
                      ) order by ho.observed_at) as observations
               from veto.intelligence_hypothesis_outcomes ho
               join veto.intelligence_hypotheses h on h.hypothesis_id=ho.hypothesis_id
               join veto.intelligence_assessments a on a.assessment_id=ho.assessment_id
               join veto.intelligence_missions m on m.mission_id=a.mission_id
               where ho.market_regime is not null
               group by h.statement,m.target,ho.market_regime"""
        )
        updated=0
        for row in groups:
            observations=tuple(HypothesisOutcomeAssociation(
                hypothesis_id=str(item["hypothesis_id"]),status=str(item["status"]),
                posterior_score=float(item["posterior_score"]),coverage=float(item["coverage"]),
                outcome_classification=str(item["outcome"]),materiality=float(item["materiality"]),
                association_label=str(item["label"]),
            ) for item in (row["observations"] or []))
            perf=summarize_hypothesis_performance(
                str(row["statement"]),observations,current_prior=float(row["prior"]),minimum_sample=minimum_sample,
            )
            gate=evaluate_prior_promotion(perf)
            await conn.execute(
                """insert into veto.intelligence_hypothesis_performance(
                    hypothesis_key,target_class,market_regime,computed_at,methodology_version,n,
                    useful_support_rate,false_alarm_rate,material_outcome_rate,mean_materiality,
                    observed_prior,suggested_prior,sample_status
                   ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
                   on conflict(hypothesis_key,target_class,market_regime) do update set
                    computed_at=excluded.computed_at,methodology_version=excluded.methodology_version,
                    n=excluded.n,useful_support_rate=excluded.useful_support_rate,false_alarm_rate=excluded.false_alarm_rate,
                    material_outcome_rate=excluded.material_outcome_rate,mean_materiality=excluded.mean_materiality,
                    observed_prior=excluded.observed_prior,suggested_prior=excluded.suggested_prior,
                    sample_status=excluded.sample_status""",
                perf.hypothesis_key,str(row["target"]),str(row["market_regime"]),datetime.now(timezone.utc),
                HYPOTHESIS_MEMORY_VERSION,perf.n,perf.useful_support_rate,perf.false_alarm_rate,
                perf.material_outcome_rate,perf.mean_materiality,perf.observed_prior,
                gate.approved_prior if gate.status=="ELIGIBLE_FOR_SHADOW" else None,
                "OBSERVED" if gate.status=="ELIGIBLE_FOR_SHADOW" else "INSUFFICIENT",
            )
            updated+=1
    return updated


async def materialize_shadow_replays(pool:asyncpg.Pool,*,limit:int=300)->int:
    async with pool.acquire() as conn:
        rows=await conn.fetch(
            """select ho.assessment_id::text,ho.hypothesis_id::text,ho.horizon,
                      ho.hypothesis_status,ho.posterior_score::float as posterior,
                      ho.intelligence_outcome_classification,ho.materiality::float as materiality,
                      ho.association_label,ho.market_regime,m.target,h.statement,h.prior::float as baseline_prior,
                      p.suggested_prior::float as challenger_prior
               from veto.intelligence_hypothesis_outcomes ho
               join veto.intelligence_hypotheses h on h.hypothesis_id=ho.hypothesis_id
               join veto.intelligence_assessments a on a.assessment_id=ho.assessment_id
               join veto.intelligence_missions m on m.mission_id=a.mission_id
               join veto.intelligence_hypothesis_performance p
                 on p.hypothesis_key=h.statement and p.target_class=m.target and p.market_regime=ho.market_regime
               where p.suggested_prior is not null
                 and not exists(select 1 from veto.intelligence_hypothesis_shadow_runs s
                   where s.assessment_id=ho.assessment_id and s.hypothesis_id=ho.hypothesis_id
                     and s.horizon=ho.horizon and s.methodology_version=$1)
               order by ho.observed_at limit $2""",HYPOTHESIS_SHADOW_VERSION,limit,
        )
        created=0
        for row in rows:
            comparison=compare_shadow(
                baseline_prior=float(row["baseline_prior"]),challenger_prior=float(row["challenger_prior"]),
                observed_posterior=float(row["posterior"]),association_label=str(row["association_label"]),
                outcome_classification=str(row["intelligence_outcome_classification"]),materiality=float(row["materiality"]),
            )
            await conn.execute(
                """insert into veto.intelligence_hypothesis_shadow_runs(
                    assessment_id,hypothesis_id,horizon,target,market_regime,baseline_prior,challenger_prior,
                    observed_posterior,challenger_posterior,evaluation_target,baseline_brier,challenger_brier,
                    delta_brier,outcome_classification,materiality,methodology_version
                   ) values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
                   on conflict do nothing""",
                row["assessment_id"],row["hypothesis_id"],row["horizon"],row["target"],row["market_regime"],
                comparison.baseline_prior,comparison.challenger_prior,comparison.observed_posterior,
                comparison.challenger_posterior,comparison.evaluation_target,comparison.baseline_brier,
                comparison.challenger_brier,comparison.delta_brier,row["intelligence_outcome_classification"],
                float(row["materiality"]),HYPOTHESIS_SHADOW_VERSION,
            )
            created+=1
    return created


async def recompute_shadow_performance(pool:asyncpg.Pool,*,minimum_sample:int=50)->int:
    async with pool.acquire() as conn:
        rows=await conn.fetch(
            """select h.statement,s.target,s.market_regime,count(*) filter(where s.evaluation_target is not null)::int as n,
                      avg(s.baseline_brier) filter(where s.evaluation_target is not null)::float as baseline_brier,
                      avg(s.challenger_brier) filter(where s.evaluation_target is not null)::float as challenger_brier,
                      avg(s.delta_brier) filter(where s.evaluation_target is not null)::float as delta_brier,
                      avg((s.delta_brier>0)::int) filter(where s.evaluation_target is not null)::float as win_rate,
                      avg((s.materiality>=0.45)::int)::float as material_rate
               from veto.intelligence_hypothesis_shadow_runs s
               join veto.intelligence_hypotheses h on h.hypothesis_id=s.hypothesis_id
               group by h.statement,s.target,s.market_regime"""
        )
        updated=0
        for row in rows:
            n=int(row["n"] or 0); baseline=row["baseline_brier"]; challenger=row["challenger_brier"]
            win=float(row["win_rate"] or 0.0); material=float(row["material_rate"] or 0.0)
            if n<minimum_sample:
                status="INSUFFICIENT"
            elif baseline is not None and challenger is not None and float(challenger)<float(baseline) and win>=0.55 and material>=0.35:
                status="PROMOTION_REVIEW"
            else:
                status="HOLD_SHADOW"
            await conn.execute(
                """insert into veto.intelligence_hypothesis_shadow_performance(
                    hypothesis_key,target_class,market_regime,computed_at,methodology_version,n,
                    baseline_brier,challenger_brier,mean_delta_brier,challenger_win_rate,material_sample_rate,status
                   ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
                   on conflict(hypothesis_key,target_class,market_regime) do update set
                    computed_at=excluded.computed_at,methodology_version=excluded.methodology_version,n=excluded.n,
                    baseline_brier=excluded.baseline_brier,challenger_brier=excluded.challenger_brier,
                    mean_delta_brier=excluded.mean_delta_brier,challenger_win_rate=excluded.challenger_win_rate,
                    material_sample_rate=excluded.material_sample_rate,status=excluded.status""",
                row["statement"],row["target"],row["market_regime"],datetime.now(timezone.utc),HYPOTHESIS_SHADOW_VERSION,
                n,baseline,challenger,row["delta_brier"],win,material,status,
            )
            updated+=1
    return updated


async def hypothesis_regime_shadow_loop(
    pool:asyncpg.Pool,reader:ClickHouseIntelligenceReader,*,interval_seconds:int=900,
)->None:
    while True:
        try:
            await tag_assessment_regimes(pool,reader)
            await recompute_regime_hypothesis_performance(pool)
            await materialize_shadow_replays(pool)
            await recompute_shadow_performance(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"fio-regime-shadow error: {exc}")
        await asyncio.sleep(interval_seconds)
