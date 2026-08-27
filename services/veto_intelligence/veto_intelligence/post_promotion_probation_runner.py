from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone

import asyncpg

from .post_promotion_probation import ProbationInputs, assess_post_promotion_probation


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


def _json_number(payload, key: str):
    if not payload:
        return None
    value = payload.get(key)
    return None if value is None else float(value)


def _json_int(payload, key: str) -> int:
    if not payload:
        return 0
    value = payload.get(key)
    return int(value or 0)


async def _observed_stats(
    conn: asyncpg.Connection,
    *,
    playbook_id: str,
    started_at: datetime,
    cutoff_at: datetime,
    evidence_horizon_hours: int,
):
    return await conn.fetchrow(
        """select
             count(*) filter(where x.evidence_complete)::int as n,
             case when count(*) filter(where x.evidence_complete)>0 then
               count(*) filter(where x.evidence_complete and x.status in ('EFFECTIVE','PARTIALLY_EFFECTIVE'))::numeric /
               count(*) filter(where x.evidence_complete) end as effectiveness_rate,
             case when count(*) filter(where x.evidence_complete)>0 then
               count(*) filter(where x.evidence_complete and x.status='REGRESSED')::numeric /
               count(*) filter(where x.evidence_complete) end as regression_rate,
             percentile_cont(0.5) within group(order by x.recovery_hours)
               filter(where x.evidence_complete and x.recovery_hours is not null) as median_recovery_hours
           from veto.enterprise_remediation_effectiveness x
           join veto.enterprise_operator_cases c on c.case_id=x.case_id
           where x.playbook_id=$1
             and x.horizon_hours=$2
             and x.methodology_version='remediation-effectiveness-v1'
             and c.resolved_at >= $3
             and c.resolved_at < $4""",
        playbook_id,
        evidence_horizon_hours,
        started_at,
        cutoff_at,
    )


async def recompute_post_promotion_probations(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        required = (
            "veto.remediation_promotion_probations",
            "veto.remediation_promotion_probation_observations",
            "veto.enterprise_remediation_effectiveness",
            "veto.enterprise_operator_cases",
        )
        if not all([await _exists(conn, name) for name in required]):
            return 0

        rows = await conn.fetch(
            """select * from veto.remediation_promotion_probations
               where status in ('ACTIVE','WATCH','ROLLBACK_REVIEW')
               order by started_at"""
        )
        now = datetime.now(timezone.utc)
        written = 0

        for p in rows:
            for horizon_days, evidence_horizon_hours, baseline_key, min_key in (
                (7, 24, "baseline_24h", "min_7d_cases"),
                (30, 168, "baseline_168h", "min_30d_cases"),
            ):
                target_at = p["started_at"] + timedelta(days=horizon_days)
                if now < target_at:
                    continue
                already = await conn.fetchval(
                    """select 1 from veto.remediation_promotion_probation_observations
                       where probation_id=$1 and horizon_days=$2
                         and methodology_version='post-promotion-probation-v1'""",
                    p["probation_id"],
                    horizon_days,
                )
                if already:
                    continue

                observed = await _observed_stats(
                    conn,
                    playbook_id=str(p["new_champion_id"]),
                    started_at=p["started_at"],
                    cutoff_at=target_at,
                    evidence_horizon_hours=evidence_horizon_hours,
                )
                baseline = dict(p[baseline_key] or {})
                inputs = ProbationInputs(
                    baseline_cases=_json_int(baseline, "evaluated_cases"),
                    baseline_effectiveness_rate=_json_number(baseline, "effectiveness_rate"),
                    baseline_regression_rate=_json_number(baseline, "regression_rate"),
                    baseline_median_recovery_hours=_json_number(baseline, "median_recovery_hours"),
                    observed_cases=int(observed["n"] or 0),
                    observed_effectiveness_rate=None if observed["effectiveness_rate"] is None else float(observed["effectiveness_rate"]),
                    observed_regression_rate=None if observed["regression_rate"] is None else float(observed["regression_rate"]),
                    observed_median_recovery_hours=None if observed["median_recovery_hours"] is None else float(observed["median_recovery_hours"]),
                    min_cases=int(p[min_key]),
                    watch_effectiveness_drop=float(p["watch_effectiveness_drop"]),
                    rollback_effectiveness_drop=float(p["rollback_effectiveness_drop"]),
                    watch_regression_increase=float(p["watch_regression_increase"]),
                    rollback_regression_increase=float(p["rollback_regression_increase"]),
                    watch_recovery_slowdown_hours=float(p["watch_recovery_slowdown_hours"]),
                )
                assessment = assess_post_promotion_probation(inputs)

                await conn.execute(
                    """insert into veto.remediation_promotion_probation_observations(
                         probation_id,horizon_days,evidence_horizon_hours,evaluated_cases,
                         effectiveness_rate,regression_rate,median_recovery_hours,
                         baseline_evaluated_cases,baseline_effectiveness_rate,baseline_regression_rate,
                         baseline_median_recovery_hours,effectiveness_delta,regression_delta,recovery_hours_delta,
                         state,reasons,evidence_complete,methodology_version)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18)""",
                    p["probation_id"],
                    horizon_days,
                    evidence_horizon_hours,
                    inputs.observed_cases,
                    inputs.observed_effectiveness_rate,
                    inputs.observed_regression_rate,
                    inputs.observed_median_recovery_hours,
                    inputs.baseline_cases,
                    inputs.baseline_effectiveness_rate,
                    inputs.baseline_regression_rate,
                    inputs.baseline_median_recovery_hours,
                    assessment.effectiveness_delta,
                    assessment.regression_delta,
                    assessment.recovery_hours_delta,
                    assessment.state,
                    json.dumps(list(assessment.reasons)),
                    assessment.evidence_complete,
                    assessment.methodology_version,
                )
                written += 1

                if assessment.state == "ROLLBACK_REVIEW":
                    await conn.execute(
                        """update veto.remediation_promotion_probations
                           set status='ROLLBACK_REVIEW',rollback_review_opened_at=coalesce(rollback_review_opened_at,now())
                           where probation_id=$1 and status<>'ROLLED_BACK'""",
                        p["probation_id"],
                    )
                elif p["status"] != "ROLLBACK_REVIEW" and assessment.state == "WATCH":
                    await conn.execute(
                        "update veto.remediation_promotion_probations set status='WATCH' where probation_id=$1 and status='ACTIVE'",
                        p["probation_id"],
                    )
                elif horizon_days == 30 and p["status"] != "ROLLBACK_REVIEW":
                    if assessment.state == "ON_TRACK":
                        await conn.execute(
                            """update veto.remediation_promotion_probations
                               set status='COMPLETED',completed_at=now()
                               where probation_id=$1 and status in ('ACTIVE','WATCH')""",
                            p["probation_id"],
                        )
                    elif assessment.state == "PENDING_EVIDENCE":
                        await conn.execute(
                            "update veto.remediation_promotion_probations set status='WATCH' where probation_id=$1 and status='ACTIVE'",
                            p["probation_id"],
                        )

        return written


async def post_promotion_probation_loop(pool: asyncpg.Pool, *, interval_seconds: int = 1800) -> None:
    while True:
        try:
            await recompute_post_promotion_probations(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"post-promotion-probation error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
