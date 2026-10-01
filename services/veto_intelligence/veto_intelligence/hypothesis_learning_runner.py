from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

import asyncpg

from .hypothesis_memory import (
    HYPOTHESIS_MEMORY_VERSION,
    HypothesisOutcomeAssociation,
    classify_hypothesis_association,
    summarize_hypothesis_performance,
)

def _json_rows(value: object) -> tuple[dict, ...]:
    if value is None:
        return ()
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError:
            return ()
    if isinstance(value, dict):
        value = [value]
    if not isinstance(value, (list, tuple)):
        return ()
    rows: list[dict] = []
    for item in value:
        if isinstance(item, str):
            try:
                item = json.loads(item)
            except json.JSONDecodeError:
                continue
        if isinstance(item, dict):
            rows.append(item)
    return tuple(rows)



async def materialize_hypothesis_outcomes(pool: asyncpg.Pool, *, limit: int = 200) -> int:
    created=0
    async with pool.acquire() as conn:
        rows=await conn.fetch(
            """select o.outcome_id::text,o.assessment_id::text,o.horizon,o.classification,
                      coalesce(o.materiality,0)::float as materiality,o.observed_at,
                      a.hypothesis_assessments,a.mission_id::text,m.target
               from veto.intelligence_outcomes o
               join veto.intelligence_assessments a on a.assessment_id=o.assessment_id
               join veto.intelligence_missions m on m.mission_id=a.mission_id
               where exists (
                 select 1 from jsonb_array_elements(a.hypothesis_assessments) x
                 where not exists (
                   select 1 from veto.intelligence_hypothesis_outcomes ho
                   where ho.assessment_id=o.assessment_id
                     and ho.horizon=o.horizon
                     and ho.hypothesis_id=(x->>'hypothesis_id')::uuid
                 )
               )
               order by o.observed_at
               limit $1""",
            limit,
        )
        for row in rows:
            for item in _json_rows(row["hypothesis_assessments"]):
                association=classify_hypothesis_association(
                    hypothesis_id=str(item.get("hypothesis_id")),
                    status=str(item.get("status","UNRESOLVED")),
                    posterior_score=float(item.get("posterior_score") or 0.5),
                    coverage=float(item.get("evidence_coverage") or 0.0),
                    outcome_classification=str(row["classification"]),
                    materiality=float(row["materiality"]),
                )
                await conn.execute(
                    """insert into veto.intelligence_hypothesis_outcomes(
                        assessment_id,hypothesis_id,horizon,hypothesis_status,posterior_score,
                        hypothesis_coverage,intelligence_outcome_classification,materiality,
                        association_label,market_regime,observed_at,methodology_version
                    ) values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,null,$10,$11)
                    on conflict(assessment_id,hypothesis_id,horizon) do nothing""",
                    row["assessment_id"],association.hypothesis_id,row["horizon"],association.status,
                    association.posterior_score,association.coverage,association.outcome_classification,
                    association.materiality,association.association_label,row["observed_at"],HYPOTHESIS_MEMORY_VERSION,
                )
                created+=1
    return created


async def recompute_hypothesis_performance(pool: asyncpg.Pool, *, minimum_sample: int = 30) -> int:
    updated=0
    async with pool.acquire() as conn:
        hypotheses=await conn.fetch(
            """select h.statement,h.prior::float as prior,
                      coalesce(m.target,'GLOBAL') as target,
                      array_agg(jsonb_build_object(
                        'hypothesis_id',ho.hypothesis_id::text,
                        'status',ho.hypothesis_status,
                        'posterior_score',ho.posterior_score,
                        'coverage',ho.hypothesis_coverage,
                        'outcome',ho.intelligence_outcome_classification,
                        'materiality',ho.materiality,
                        'label',ho.association_label
                      ) order by ho.observed_at) as observations
               from veto.intelligence_hypotheses h
               join veto.intelligence_missions m on m.mission_id=h.mission_id
               join veto.intelligence_hypothesis_outcomes ho on ho.hypothesis_id=h.hypothesis_id
               group by h.statement,h.prior,m.target"""
        )
        for row in hypotheses:
            observations=[]
            for item in _json_rows(row["observations"]):
                observations.append(HypothesisOutcomeAssociation(
                    hypothesis_id=str(item["hypothesis_id"]),status=str(item["status"]),
                    posterior_score=float(item["posterior_score"]),coverage=float(item["coverage"]),
                    outcome_classification=str(item["outcome"]),materiality=float(item["materiality"]),
                    association_label=str(item["label"]),
                ))
            perf=summarize_hypothesis_performance(
                str(row["statement"]),observations,current_prior=float(row["prior"]),
                minimum_sample=minimum_sample,
            )
            await conn.execute(
                """insert into veto.intelligence_hypothesis_performance(
                    hypothesis_key,target_class,market_regime,computed_at,methodology_version,n,
                    useful_support_rate,false_alarm_rate,material_outcome_rate,mean_materiality,
                    observed_prior,suggested_prior,sample_status
                ) values($1,$2,'ALL',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
                on conflict(hypothesis_key,target_class,market_regime) do update set
                    computed_at=excluded.computed_at,methodology_version=excluded.methodology_version,
                    n=excluded.n,useful_support_rate=excluded.useful_support_rate,
                    false_alarm_rate=excluded.false_alarm_rate,material_outcome_rate=excluded.material_outcome_rate,
                    mean_materiality=excluded.mean_materiality,observed_prior=excluded.observed_prior,
                    suggested_prior=excluded.suggested_prior,sample_status=excluded.sample_status""",
                perf.hypothesis_key,str(row["target"]),datetime.now(timezone.utc),HYPOTHESIS_MEMORY_VERSION,
                perf.n,perf.useful_support_rate,perf.false_alarm_rate,perf.material_outcome_rate,
                perf.mean_materiality,perf.observed_prior,perf.suggested_prior,
                "OBSERVED" if perf.suggested_prior is not None else "INSUFFICIENT",
            )
            updated+=1
    return updated


async def hypothesis_learning_loop(
    pool: asyncpg.Pool,
    *,
    interval_seconds: int = 3600,
    startup_delay_seconds: int = 900,
) -> None:
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
    while True:
        try:
            await materialize_hypothesis_outcomes(pool)
            await recompute_hypothesis_performance(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"fio-hypothesis-learning error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
