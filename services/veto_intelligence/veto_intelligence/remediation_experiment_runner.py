from __future__ import annotations

import asyncio
import json

import asyncpg

from .remediation_experiments import ExperimentPolicy, assign_experiment, should_pause_experiment


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def recompute_remediation_experiments(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        required=(
            "veto.remediation_experiments",
            "veto.remediation_experiment_assignments",
            "veto.remediation_experiment_guardrails",
            "veto.enterprise_operator_cases",
            "veto.enterprise_remediation_effectiveness",
            "veto.remediation_case_playbook_applications",
        )
        if not all([await _exists(conn, name) for name in required]):
            return 0
        experiments=await conn.fetch("select * from veto.remediation_experiments where state='RUNNING' order by started_at")
        changes=0
        for e in experiments:
            assigned=int(await conn.fetchval("select count(*) from veto.remediation_experiment_assignments where experiment_id=$1",e["experiment_id"]) or 0)
            if assigned >= int(e["max_cases"]):
                await conn.execute("update veto.remediation_experiments set state='COMPLETED',completed_at=now(),stop_reason='max_cases_reached' where experiment_id=$1 and state='RUNNING'",e["experiment_id"])
                changes+=1
                continue
            champion_cases=int(await conn.fetchval("""select count(*)
                from veto.enterprise_remediation_effectiveness x
                join veto.remediation_experiment_assignments a on a.case_id=x.case_id
                join veto.remediation_case_playbook_applications app on app.assignment_id=a.assignment_id
                where a.experiment_id=$1 and app.application_source='EXPERIMENT_CHAMPION'
                  and x.playbook_id=app.playbook_id and x.horizon_hours=720 and x.evidence_complete""",e["experiment_id"]) or 0)
            challenger_row=await conn.fetchrow("""select count(*)::int n,
                avg(case when x.status='REGRESSED' then 1.0 else 0.0 end) regression_rate,
                avg(case when x.status in ('EFFECTIVE','PARTIALLY_EFFECTIVE') then 1.0 else 0.0 end) effectiveness_rate
                from veto.enterprise_remediation_effectiveness x
                join veto.remediation_experiment_assignments a on a.case_id=x.case_id
                join veto.remediation_case_playbook_applications app on app.assignment_id=a.assignment_id
                where a.experiment_id=$1 and app.application_source='EXPERIMENT_CHALLENGER'
                  and x.playbook_id=app.playbook_id and x.horizon_hours=720 and x.evidence_complete""",e["experiment_id"])
            challenger_cases=int(challenger_row["n"] or 0)
            regression=None if challenger_row["regression_rate"] is None else float(challenger_row["regression_rate"])
            effectiveness=None if challenger_row["effectiveness_rate"] is None else float(challenger_row["effectiveness_rate"])
            pause,reason=should_pause_experiment(challenger_cases=challenger_cases,challenger_regression_rate=regression,stop_regression_rate=float(e["stop_regression_rate"]))
            guard_state="PAUSE_REQUIRED" if pause else ("REVIEW_READY" if challenger_cases>=int(e["min_cases_before_review"]) and champion_cases>=int(e["min_cases_before_review"]) else ("WITHIN_GUARDRAILS" if challenger_cases>=5 else "INSUFFICIENT"))
            await conn.execute("""insert into veto.remediation_experiment_guardrails(experiment_id,champion_cases,challenger_cases,challenger_regression_rate,challenger_effectiveness_rate,state,reason)
                values($1,$2,$3,$4,$5,$6,$7)""",e["experiment_id"],champion_cases,challenger_cases,regression,effectiveness,guard_state,reason)
            if pause:
                await conn.execute("update veto.remediation_experiments set state='PAUSED',paused_at=now(),stop_reason=$2 where experiment_id=$1 and state='RUNNING'",e["experiment_id"],reason)
                changes+=1
                continue
            policy=ExperimentPolicy(
                experiment_id=str(e["experiment_id"]),problem_class=str(e["problem_class"]),champion_playbook=str(e["champion_playbook_id"]),challenger_playbook=str(e["challenger_playbook_id"]),
                rollout_pct=float(e["rollout_pct"]),max_cases=int(e["max_cases"]),min_cases_before_review=int(e["min_cases_before_review"]),stop_regression_rate=float(e["stop_regression_rate"]),eligibility=dict(e["eligibility"] or {}),
            )
            capacity=max(0,int(e["max_cases"])-assigned)
            if capacity==0: continue
            cases=await conn.fetch("""select c.case_id,c.contract_id,c.severity,c.source_type,c.status,
                       h.state health_state,s.state sla_state,r.state renewal_state
                from veto.enterprise_operator_cases c
                left join lateral (select state from veto.enterprise_customer_health h where h.contract_id=c.contract_id order by generated_at desc limit 1) h on true
                left join lateral (select state from veto.enterprise_sla_assessments s where s.contract_id=c.contract_id and s.window_hours=720 order by generated_at desc limit 1) s on true
                left join lateral (select state from veto.renewal_expansion_assessments r where r.contract_id=c.contract_id order by generated_at desc limit 1) r on true
                where c.status='OPEN' and not exists(select 1 from veto.remediation_experiment_assignments a where a.experiment_id=$1 and a.case_id=c.case_id)
                order by c.created_at limit $2""",e["experiment_id"],capacity)
            for c in cases:
                problem_class={"SLA_BREACH":"SLA_BREACH","RENEWAL_RISK":"CHURN_RISK","ENTITLEMENT":"ENTITLEMENT_PRESSURE","VALUE_EVIDENCE":"VALUE_EVIDENCE"}.get(str(c["source_type"]),str(c["source_type"]))
                if problem_class != str(e["problem_class"]):
                    continue
                signals={"severity":str(c["severity"]),"source_type":str(c["source_type"]),"health_state":None if c["health_state"] is None else str(c["health_state"]),"sla_state":None if c["sla_state"] is None else str(c["sla_state"]),"renewal_state":None if c["renewal_state"] is None else str(c["renewal_state"])}
                result=assign_experiment(policy,str(c["case_id"]),signals)
                if not result.eligible:
                    continue
                playbook=policy.challenger_playbook if result.arm=="CHALLENGER" else policy.champion_playbook
                await conn.execute("""insert into veto.remediation_experiment_assignments(experiment_id,case_id,assigned_arm,assigned_playbook_id,bucket,eligibility_snapshot)
                    values($1,$2,$3,$4,$5,$6::jsonb) on conflict(experiment_id,case_id) do nothing""",e["experiment_id"],c["case_id"],result.arm,playbook,result.bucket,json.dumps(signals))
                changes+=1
        return changes


async def remediation_experiment_loop(pool: asyncpg.Pool, *, interval_seconds: int=1800) -> None:
    while True:
        try:
            await recompute_remediation_experiments(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"remediation-experiment error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
