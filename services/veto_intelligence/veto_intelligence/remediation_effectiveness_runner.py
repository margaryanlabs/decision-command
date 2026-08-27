from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone

import asyncpg

from .remediation_effectiveness import EffectivenessInputs, assess_remediation_effectiveness


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def _latest_before(conn: asyncpg.Connection, table: str, contract_id, ts, fields: str, order_col: str = "generated_at"):
    return await conn.fetchrow(
        f"select {fields} from {table} where contract_id=$1 and {order_col} <= $2 order by {order_col} desc limit 1",
        contract_id,
        ts,
    )


async def _latest_after(conn: asyncpg.Connection, table: str, contract_id, ts, fields: str, order_col: str = "generated_at"):
    return await conn.fetchrow(
        f"select {fields} from {table} where contract_id=$1 and {order_col} >= $2 order by {order_col} asc limit 1",
        contract_id,
        ts,
    )


async def recompute_remediation_effectiveness(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        required = [
            "veto.enterprise_remediation_effectiveness",
            "veto.enterprise_remediation_playbook_performance",
            "veto.enterprise_operator_cases",
            "veto.enterprise_customer_health",
            "veto.enterprise_sla_assessments",
            "veto.renewal_expansion_assessments",
            "veto.remediation_case_playbook_applications",
        ]
        if not all([await _exists(conn, name) for name in required]):
            return 0

        cases = await conn.fetch(
            """select c.case_id,c.contract_id,c.resolved_at,
                      r.recommendation_id,
                      coalesce(app.playbook_id,r.playbook_id) as playbook_id,
                      app.application_source,
                      exp.assignment_id
               from veto.enterprise_operator_cases c
               left join lateral (
                 select a.assignment_id
                 from veto.remediation_experiment_assignments a
                 where a.case_id=c.case_id
                 order by a.assigned_at desc limit 1
               ) exp on true
               left join veto.remediation_case_playbook_applications app
                 on app.assignment_id=exp.assignment_id
               left join lateral (
                 select recommendation_id,playbook_id
                 from veto.enterprise_remediation_recommendations rr
                 where rr.contract_id=c.contract_id and rr.review_state='ACCEPTED'
                   and rr.reviewed_at <= c.resolved_at
                 order by rr.reviewed_at desc limit 1
               ) r on true
               where c.status='RESOLVED' and c.resolved_at is not null
                 and (exp.assignment_id is null or app.application_id is not null)"""
        )
        written = 0
        now = datetime.now(timezone.utc)
        outcome_exists = await _exists(conn, "veto.pilot_outcome_reports")

        for c in cases:
            hours = max(0.0, (now - c["resolved_at"]).total_seconds() / 3600.0)
            for horizon in (24, 168, 720):
                if hours < horizon:
                    continue
                already = await conn.fetchval(
                    """select 1 from veto.enterprise_remediation_effectiveness
                       where case_id=$1 and horizon_hours=$2 and methodology_version='remediation-effectiveness-v1'""",
                    c["case_id"], horizon,
                )
                if already:
                    continue

                target_ts = c["resolved_at"] + timedelta(hours=horizon)
                health_before = await _latest_before(conn, "veto.enterprise_customer_health", c["contract_id"], c["resolved_at"], "state,score")
                health_after = await _latest_after(conn, "veto.enterprise_customer_health", c["contract_id"], target_ts, "state,score")
                sla_before = await _latest_before(conn, "veto.enterprise_sla_assessments", c["contract_id"], c["resolved_at"], "state,renewal_risk")
                sla_after = await _latest_after(conn, "veto.enterprise_sla_assessments", c["contract_id"], target_ts, "state,renewal_risk")
                renewal_before = await _latest_before(conn, "veto.renewal_expansion_assessments", c["contract_id"], c["resolved_at"], "state")
                renewal_after = await _latest_after(conn, "veto.renewal_expansion_assessments", c["contract_id"], target_ts, "state")

                before_edge = after_edge = None
                if outcome_exists:
                    before_edge = await conn.fetchval(
                        """select positive_net_edge_rate from veto.pilot_outcome_reports r
                           join veto.enterprise_contracts ec on ec.workspace_id=r.workspace_id
                           where ec.contract_id=$1 and r.generated_at <= $2 and r.attribution_status='ATTRIBUTED'
                           order by r.generated_at desc limit 1""", c["contract_id"], c["resolved_at"]
                    )
                    after_edge = await conn.fetchval(
                        """select positive_net_edge_rate from veto.pilot_outcome_reports r
                           join veto.enterprise_contracts ec on ec.workspace_id=r.workspace_id
                           where ec.contract_id=$1 and r.generated_at >= $2 and r.attribution_status='ATTRIBUTED'
                           order by r.generated_at asc limit 1""", c["contract_id"], target_ts
                    )

                assessment = assess_remediation_effectiveness(EffectivenessInputs(
                    playbook_id=c["playbook_id"],
                    baseline_health_state=None if health_before is None else str(health_before["state"]),
                    post_health_state=None if health_after is None else str(health_after["state"]),
                    baseline_sla_state=None if sla_before is None else str(sla_before["state"]),
                    post_sla_state=None if sla_after is None else str(sla_after["state"]),
                    baseline_renewal_state=None if renewal_before is None else str(renewal_before["state"]),
                    post_renewal_state=None if renewal_after is None else str(renewal_after["state"]),
                    baseline_positive_net_edge_rate=None if before_edge is None else float(before_edge),
                    post_positive_net_edge_rate=None if after_edge is None else float(after_edge),
                    hours_since_resolution=float(horizon),
                ))
                baseline = {
                    "health": None if health_before is None else dict(health_before),
                    "sla": None if sla_before is None else dict(sla_before),
                    "renewal": None if renewal_before is None else dict(renewal_before),
                    "positive_net_edge_rate": None if before_edge is None else float(before_edge),
                    "experiment_assignment_id": None if c["assignment_id"] is None else str(c["assignment_id"]),
                    "application_source": c["application_source"],
                }
                post = {
                    "target_ts": target_ts.isoformat(),
                    "health": None if health_after is None else dict(health_after),
                    "sla": None if sla_after is None else dict(sla_after),
                    "renewal": None if renewal_after is None else dict(renewal_after),
                    "positive_net_edge_rate": None if after_edge is None else float(after_edge),
                }
                await conn.execute(
                    """insert into veto.enterprise_remediation_effectiveness(
                         case_id,contract_id,recommendation_id,playbook_id,horizon_hours,status,
                         effectiveness_score,recovery_hours,improved_dimensions,regressed_dimensions,
                         baseline_snapshot,post_snapshot,evidence_complete,methodology_version)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,$13,$14)""",
                    c["case_id"], c["contract_id"], c["recommendation_id"], c["playbook_id"], horizon,
                    assessment.status, assessment.effectiveness_score, assessment.recovery_hours,
                    json.dumps(list(assessment.improved_dimensions)), json.dumps(list(assessment.regressed_dimensions)),
                    json.dumps(baseline, default=str), json.dumps(post, default=str), assessment.evidence_complete,
                    assessment.methodology_version,
                )
                written += 1

        await conn.execute(
            """insert into veto.enterprise_remediation_playbook_performance(
                 playbook_id,evaluated_cases,effective_cases,partial_cases,regressed_cases,
                 effectiveness_rate,regression_rate,median_recovery_hours,sample_status,updated_at,methodology_version)
               select playbook_id,
                      count(*) filter(where horizon_hours=720 and evidence_complete),
                      count(*) filter(where horizon_hours=720 and status='EFFECTIVE'),
                      count(*) filter(where horizon_hours=720 and status='PARTIALLY_EFFECTIVE'),
                      count(*) filter(where horizon_hours=720 and status='REGRESSED'),
                      case when count(*) filter(where horizon_hours=720 and evidence_complete)>0 then
                        (count(*) filter(where horizon_hours=720 and status in ('EFFECTIVE','PARTIALLY_EFFECTIVE')))::numeric /
                        count(*) filter(where horizon_hours=720 and evidence_complete) end,
                      case when count(*) filter(where horizon_hours=720 and evidence_complete)>0 then
                        (count(*) filter(where horizon_hours=720 and status='REGRESSED'))::numeric /
                        count(*) filter(where horizon_hours=720 and evidence_complete) end,
                      percentile_cont(0.5) within group(order by recovery_hours) filter(where horizon_hours=720 and recovery_hours is not null),
                      case when count(*) filter(where horizon_hours=720 and evidence_complete)>=30 then 'QUALIFIED'
                           when count(*) filter(where horizon_hours=720 and evidence_complete)>=10 then 'OBSERVED'
                           else 'INSUFFICIENT' end,
                      now(),'remediation-effectiveness-v1'
               from veto.enterprise_remediation_effectiveness
               where playbook_id is not null
               group by playbook_id
               on conflict(playbook_id) do update set
                 evaluated_cases=excluded.evaluated_cases,effective_cases=excluded.effective_cases,
                 partial_cases=excluded.partial_cases,regressed_cases=excluded.regressed_cases,
                 effectiveness_rate=excluded.effectiveness_rate,regression_rate=excluded.regression_rate,
                 median_recovery_hours=excluded.median_recovery_hours,sample_status=excluded.sample_status,
                 updated_at=excluded.updated_at,methodology_version=excluded.methodology_version"""
        )
        return written


async def remediation_effectiveness_loop(pool: asyncpg.Pool, *, interval_seconds: int = 3600) -> None:
    while True:
        try:
            await recompute_remediation_effectiveness(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"remediation-effectiveness error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
