from __future__ import annotations

import asyncio
import json

import asyncpg

from .renewal_intelligence import RenewalInputs, assess_renewal


def _ratio(value, limit):
    if value is None or limit in (None, 0):
        return None
    return max(0.0, float(value) / float(limit))


async def recompute_renewal_assessments(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await conn.fetchval("select to_regclass('veto.renewal_expansion_assessments')"):
            return 0
        contracts = await conn.fetch(
            """select c.contract_id,c.status,e.max_users,e.max_accounts,e.max_assets,e.api_requests_per_minute
               from veto.enterprise_contracts c
               join veto.enterprise_entitlements e on e.contract_id=c.contract_id
               where c.status in ('ACTIVE','SUSPENDED')"""
        )
        written=0
        for c in contracts:
            usage=await conn.fetchrow(
                """select * from veto.enterprise_usage_snapshots
                   where contract_id=$1 order by observed_at desc limit 1""",
                c["contract_id"],
            )
            sla=await conn.fetchrow(
                """select * from veto.enterprise_sla_assessments
                   where contract_id=$1 and window_hours=720
                   order by generated_at desc limit 1""",
                c["contract_id"],
            )
            quality=await conn.fetchrow(
                """select sample_status,overall_score
                   from veto.decision_quality_scorecards
                   order by calculated_at desc limit 1"""
            )
            outcome=await conn.fetchrow(
                """select positive_net_edge_rate
                   from veto.pilot_outcome_reports r
                   join veto.enterprise_contracts ec on ec.workspace_id=r.workspace_id
                   where ec.contract_id=$1 and r.attribution_status='ATTRIBUTED'
                   order by r.window_days desc,r.generated_at desc limit 1""",
                c["contract_id"],
            )
            breaches=0
            if usage is not None:
                raw=usage["entitlement_breaches"]
                if isinstance(raw,str):
                    try: raw=json.loads(raw)
                    except Exception: raw=[]
                breaches=len(raw or [])
            inputs=RenewalInputs(
                contract_state=str(c["status"]),
                sla_state="UNKNOWN" if sla is None else str(sla["state"]),
                renewal_risk="MEDIUM" if sla is None else str(sla["renewal_risk"]),
                user_utilization=None if usage is None else _ratio(usage["active_users"],c["max_users"]),
                account_utilization=None if usage is None else _ratio(usage["active_accounts"],c["max_accounts"]),
                asset_utilization=None if usage is None else _ratio(usage["active_assets"],c["max_assets"]),
                api_utilization=None if usage is None else _ratio(usage["api_requests_last_minute"],c["api_requests_per_minute"]),
                decision_quality_status=None if quality is None else str(quality["sample_status"]),
                decision_quality_score=None if quality is None or quality["overall_score"] is None else float(quality["overall_score"]),
                positive_net_edge_rate=None if outcome is None or outcome["positive_net_edge_rate"] is None else float(outcome["positive_net_edge_rate"]),
                entitlement_breach_count=breaches,
            )
            assessment=assess_renewal(inputs)
            await conn.execute(
                """insert into veto.renewal_expansion_assessments(
                     contract_id,state,expansion_candidates,reasons,observed_inputs,methodology_version)
                   values($1,$2,$3::jsonb,$4::jsonb,$5::jsonb,$6)""",
                c["contract_id"],assessment.state,json.dumps(list(assessment.expansion_candidates)),
                json.dumps(list(assessment.reasons)),json.dumps({
                    "sla_state":inputs.sla_state,
                    "renewal_risk":inputs.renewal_risk,
                    "user_utilization":inputs.user_utilization,
                    "account_utilization":inputs.account_utilization,
                    "asset_utilization":inputs.asset_utilization,
                    "api_utilization":inputs.api_utilization,
                    "decision_quality_status":inputs.decision_quality_status,
                    "decision_quality_score":inputs.decision_quality_score,
                    "positive_net_edge_rate":inputs.positive_net_edge_rate,
                    "entitlement_breach_count":inputs.entitlement_breach_count,
                }),assessment.methodology_version,
            )
            written+=1
        return written


async def renewal_intelligence_loop(pool: asyncpg.Pool, *, interval_seconds: int=3600) -> None:
    while True:
        try:
            await recompute_renewal_assessments(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"renewal-intelligence error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
