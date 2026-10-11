from __future__ import annotations

import asyncio
from dataclasses import asdict
from datetime import datetime, timedelta, timezone

import asyncpg

from .intelligence_outcome_engine import classify_intelligence_outcome, measure_market_outcome
from .intelligence_outcome_repository import OutcomeSourceContribution, persist_intelligence_outcome
from .outcome_worker import PricePathProvider


INTELLIGENCE_HORIZONS: dict[str, timedelta] = {
    "1h": timedelta(hours=1),
    "4h": timedelta(hours=4),
    "24h": timedelta(hours=24),
    "7d": timedelta(days=7),
}

EXPECTED_MOVE_BPS: dict[str, float] = {
    "1h": 120.0,
    "4h": 220.0,
    "24h": 400.0,
    "7d": 800.0,
}


async def _source_contributions(
    connection: asyncpg.Connection,
    *,
    mission_id: str,
    generated_at: datetime,
) -> tuple[OutcomeSourceContribution, ...]:
    rows = await connection.fetch(
        """select source,
                  array_agg(evidence_id::text order by known_at) as evidence_ids,
                  min(known_at) as earliest_known_at,
                  max((confidence*reliability)::float) as strength
           from veto.intelligence_evidence
           where mission_id=$1::uuid
             and known_at <= $2
             and known_at >= $2 - interval '24 hours'
           group by source
           order by source""",
        mission_id,
        generated_at,
    )
    if not rows:
        return ()
    strengths=[max(0.0,float(row["strength"] or 0.0)) for row in rows]
    total=sum(strengths)
    weights=[1.0/len(rows)]*len(rows) if total<=0 else [value/total for value in strengths]
    return tuple(
        OutcomeSourceContribution(
            source=row["source"],
            contribution_weight=round(min(1.0,max(0.0,weight)),4),
            evidence_ids=tuple(str(value) for value in (row["evidence_ids"] or ())),
            earliest_known_at=row["earliest_known_at"],
        )
        for row,weight in zip(rows,weights)
    )


async def measure_due_intelligence_outcomes(
    pool: asyncpg.Pool,
    price_provider: PricePathProvider,
    *,
    now: datetime | None = None,
    limit: int = 30,
) -> int:
    now=now or datetime.now(timezone.utc)
    completed=0
    async with pool.acquire() as conn:
        assessments=await conn.fetch(
            """select a.assessment_id::text,a.mission_id::text,a.generated_at,
                      a.overall_coverage::float,a.confidence::float,a.warning_state,
                      a.decision_impact,a.fail_closed,a.decision_id::text,m.target
               from veto.intelligence_assessments a
               join veto.intelligence_missions m on m.mission_id=a.mission_id
               where a.generated_at <= $1::timestamptz - interval '1 hour'
                 and exists (
                   select 1
                   -- Only select unfinished horizons whose observation window
                   -- has actually matured. Future 7d holes are NOT actionable
                   -- for an assessment created an hour ago.
                   from (values
                     ('1h', interval '1 hour'),
                     ('4h', interval '4 hours'),
                     ('24h', interval '24 hours'),
                     ('7d', interval '7 days')
                   ) as h(horizon, due_after)
                   where a.generated_at + h.due_after <= $1::timestamptz
                     and not exists (
                       select 1 from veto.intelligence_outcomes o
                       where o.assessment_id=a.assessment_id and o.horizon=h.horizon
                     )
                 )
               order by a.generated_at
               limit $2""",
            now,
            limit,
        )

    for assessment in assessments:
        generated_at=assessment["generated_at"]
        for horizon,duration in INTELLIGENCE_HORIZONS.items():
            due_at=generated_at+duration
            if due_at>now:
                continue
            async with pool.acquire() as conn:
                exists=await conn.fetchval(
                    "select 1 from veto.intelligence_outcomes where assessment_id=$1::uuid and horizon=$2",
                    assessment["assessment_id"],horizon,
                )
            if exists:
                continue

            try:
                points,reference=await price_provider.path(assessment["target"],generated_at,due_at)
            except Exception as exc:
                print(f"fio-outcome price path degraded {assessment['target']} {horizon}: {exc}")
                continue
            market=measure_market_outcome([point.price for point in points])

            decision_changed=False
            avoided_adverse_move=False
            if assessment["decision_id"]:
                async with pool.acquire() as conn:
                    action=await conn.fetchrow(
                        """select action from veto.user_actions
                           where decision_id=$1::uuid and created_at >= $2
                           order by created_at asc limit 1""",
                        assessment["decision_id"],generated_at,
                    )
                if action and str(action["action"]).upper() in {"REJECT","CANCEL","REDUCE","EXIT","VETO"}:
                    decision_changed=True
                    if market is not None and market.max_adverse_excursion_bps <= -EXPECTED_MOVE_BPS[horizon]*0.55:
                        avoided_adverse_move=True

            result=classify_intelligence_outcome(
                decision_impact=assessment["decision_impact"],
                warning_state=assessment["warning_state"],
                confidence=float(assessment["confidence"]),
                coverage=float(assessment["overall_coverage"]),
                fail_closed=bool(assessment["fail_closed"]),
                market_outcome=market,
                decision_changed=decision_changed,
                avoided_adverse_move=avoided_adverse_move,
                expected_move_bps=EXPECTED_MOVE_BPS[horizon],
                false_alarm_max_move_bps=EXPECTED_MOVE_BPS[horizon]*0.30,
            )

            async with pool.acquire() as conn:
                sources=await _source_contributions(conn,mission_id=assessment["mission_id"],generated_at=generated_at)
                earliest=min((row.earliest_known_at for row in sources if row.earliest_known_at),default=None)
                source_lead=None if earliest is None else max(0.0,(generated_at-earliest).total_seconds())
                market_payload={} if market is None else {**asdict(market),"price_path_reference":reference}
                await persist_intelligence_outcome(
                    conn,
                    assessment_id=assessment["assessment_id"],
                    horizon=horizon,
                    observed_at=due_at,
                    classification=result.classification.value,
                    materiality=result.materiality,
                    market_outcome=market_payload,
                    source_lead_time_seconds=source_lead,
                    notes=result.notes,
                    sources=sources,
                )
            completed+=1
    return completed


async def intelligence_outcome_loop(
    pool: asyncpg.Pool,
    price_provider: PricePathProvider,
    *,
    interval_seconds: int = 60,
) -> None:
    while True:
        try:
            await measure_due_intelligence_outcomes(pool,price_provider)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"fio-outcome error: {exc}")
        await asyncio.sleep(interval_seconds)
