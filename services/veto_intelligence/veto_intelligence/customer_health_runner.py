from __future__ import annotations

import asyncio
import json
import os

import asyncpg

from .customer_health import CustomerHealthInputs, assess_customer_health
from .remediation_runner import recompute_remediation_recommendations
from .remediation_effectiveness_runner import recompute_remediation_effectiveness
from .remediation_policy_runner import recompute_remediation_policy_comparisons
from .remediation_experiment_runner import recompute_remediation_experiments
from .post_promotion_probation_runner import recompute_post_promotion_probations


def _ratio(value, limit):
    if value is None or limit in (None, 0):
        return None
    return max(0.0, float(value) / float(limit))


def _env_enabled(name: str) -> bool:
    return (os.getenv(name) or "").strip().lower() in {"1", "true", "yes", "on"}


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def recompute_customer_health(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await _exists(conn, "veto.enterprise_customer_health"):
            return 0
        contracts = await conn.fetch(
            """select c.contract_id,c.status,
                      e.max_users,e.max_accounts,e.max_assets,e.api_requests_per_minute
               from veto.enterprise_contracts c
               join veto.enterprise_entitlements e on e.contract_id=c.contract_id
               where c.status in ('ACTIVE','SUSPENDED')"""
        )
        written=0
        for c in contracts:
            usage=await conn.fetchrow("""select * from veto.enterprise_usage_snapshots where contract_id=$1 order by observed_at desc limit 1""",c["contract_id"])
            sla=await conn.fetchrow("""select state,renewal_risk,entitlement_breach_count from veto.enterprise_sla_assessments where contract_id=$1 and window_hours=720 order by generated_at desc limit 1""",c["contract_id"])
            renewal=await conn.fetchrow("""select state from veto.renewal_expansion_assessments where contract_id=$1 order by generated_at desc limit 1""",c["contract_id"])
            quality=await conn.fetchrow("""select sample_status,overall_score from veto.decision_quality_scorecards order by calculated_at desc limit 1""")
            outcome=await conn.fetchrow("""select positive_net_edge_rate from veto.pilot_outcome_reports r join veto.enterprise_contracts ec on ec.workspace_id=r.workspace_id where ec.contract_id=$1 and r.attribution_status='ATTRIBUTED' order by r.window_days desc,r.generated_at desc limit 1""",c["contract_id"])
            entitlement_breaches=0
            if sla is not None: entitlement_breaches=int(sla["entitlement_breach_count"] or 0)
            elif usage is not None:
                raw=usage["entitlement_breaches"]
                if isinstance(raw,str):
                    try: raw=json.loads(raw)
                    except Exception: raw=[]
                entitlement_breaches=len(raw or [])
            support_incidents=0; support_known=await _exists(conn,"veto.enterprise_support_incidents")
            if support_known:
                support_incidents=int(await conn.fetchval("""select count(*) from veto.enterprise_support_incidents where contract_id=$1 and resolved_at is null""",c["contract_id"]) or 0)
            inputs=CustomerHealthInputs(
                contract_state=str(c["status"]),sla_state=None if sla is None else str(sla["state"]),renewal_state=None if renewal is None else str(renewal["state"]),
                decision_quality_status=None if quality is None else str(quality["sample_status"]),decision_quality_score=None if quality is None or quality["overall_score"] is None else float(quality["overall_score"]),
                positive_net_edge_rate=None if outcome is None or outcome["positive_net_edge_rate"] is None else float(outcome["positive_net_edge_rate"]),
                user_utilization=None if usage is None else _ratio(usage["active_users"],c["max_users"]),account_utilization=None if usage is None else _ratio(usage["active_accounts"],c["max_accounts"]),
                asset_utilization=None if usage is None else _ratio(usage["active_assets"],c["max_assets"]),api_utilization=None if usage is None else _ratio(usage["api_requests_last_minute"],c["api_requests_per_minute"]),
                entitlement_breach_count=entitlement_breaches,open_support_incidents=support_incidents,
            )
            assessment=assess_customer_health(inputs)
            observed={"sla_state":inputs.sla_state,"renewal_state":inputs.renewal_state,"decision_quality_status":inputs.decision_quality_status,"decision_quality_score":inputs.decision_quality_score,"positive_net_edge_rate":inputs.positive_net_edge_rate,"user_utilization":inputs.user_utilization,"account_utilization":inputs.account_utilization,"asset_utilization":inputs.asset_utilization,"api_utilization":inputs.api_utilization,"entitlement_breach_count":inputs.entitlement_breach_count,"open_support_incidents":inputs.open_support_incidents if support_known else None,"support_telemetry_available":support_known}
            await conn.execute("""insert into veto.enterprise_customer_health(contract_id,state,score,confidence,priority,recommended_operator_action,reasons,observed_inputs,methodology_version) values($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9)""",c["contract_id"],assessment.state,assessment.score,assessment.confidence,assessment.priority,assessment.recommended_operator_action,json.dumps(list(assessment.reasons)),json.dumps(observed),assessment.methodology_version)
            written+=1
        return written


async def customer_health_loop(pool: asyncpg.Pool, *, interval_seconds: int=1800) -> None:
    while True:
        try:
            await recompute_customer_health(pool)
            if _env_enabled("VETO_REMEDIATION_RECOMMENDATIONS_ENABLED"):
                await recompute_remediation_recommendations(pool)
            if _env_enabled("VETO_REMEDIATION_EFFECTIVENESS_ENABLED"):
                await recompute_remediation_effectiveness(pool)
            if _env_enabled("VETO_REMEDIATION_POLICY_CHALLENGER_ENABLED"):
                await recompute_remediation_policy_comparisons(pool)
            if _env_enabled("VETO_REMEDIATION_EXPERIMENTS_ENABLED") and _env_enabled("VETO_REMEDIATION_EFFECTIVENESS_ENABLED"):
                await recompute_remediation_experiments(pool)
            if _env_enabled("VETO_POST_PROMOTION_PROBATION_ENABLED") and _env_enabled("VETO_REMEDIATION_EFFECTIVENESS_ENABLED"):
                await recompute_post_promotion_probations(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"customer-health error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
