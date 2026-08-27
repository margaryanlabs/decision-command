from __future__ import annotations

import asyncio
import json

import asyncpg

from .enterprise_contract import ContractScope, build_entitlements


def _json(value):
    if isinstance(value,str):
        try:return json.loads(value)
        except Exception:return {}
    return value or {}


async def recompute_enterprise_contracts(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await conn.fetchval("select to_regclass('veto.enterprise_contracts')"):
            return 0
        rows=await conn.fetch(
            """select r.*,w.organization_name
               from veto.pilot_commercial_recommendations r
               join veto.pilot_workspaces w on w.workspace_id=r.workspace_id
               where r.status='READY_FOR_COMMERCIAL_REVIEW'
               order by r.generated_at desc"""
        )
        written=0
        for row in rows:
            scope_raw=_json(row["requested_scope"])
            contract_id=await conn.fetchval(
                """insert into veto.enterprise_contracts(
                     workspace_id,organization_name,status,annual_price_usd,currency,renewal_mode)
                   values($1,$2,'DRAFT',$3,'USD','MANUAL')
                   on conflict do nothing
                   returning contract_id""",
                row["workspace_id"],row["organization_name"],row["annual_price_usd"],
            )
            if contract_id is None:
                contract_id=await conn.fetchval(
                    """select contract_id from veto.enterprise_contracts
                       where workspace_id=$1 and status in ('DRAFT','PENDING_SIGNATURE','ACTIVE','SUSPENDED')
                       order by created_at desc limit 1""",
                    row["workspace_id"],
                )
            if contract_id is None:
                continue
            contract=await conn.fetchrow("select * from veto.enterprise_contracts where contract_id=$1",contract_id)
            modules=tuple(str(x) for x in (scope_raw.get('modules') or []))
            ent=build_entitlements(
                ContractScope(
                    users=max(1,int(scope_raw.get('users') or 1)),
                    accounts=max(1,int(scope_raw.get('accounts') or 1)),
                    assets=max(1,len(scope_raw.get('assets') or []) or int(scope_raw.get('asset_count') or 1)),
                    modules=modules,
                    api_requests_per_minute=max(1,int(scope_raw.get('api_requests_per_minute') or 60)),
                    support_tier=str(scope_raw.get('support_tier') or 'ENTERPRISE'),
                    audit_rights=bool(scope_raw.get('audit_rights',True)),
                ),
                contract_signed=contract['signed_at'] is not None,
                security_review_passed=contract['security_review_passed_at'] is not None,
                data_rights_verified=contract['data_rights_verified_at'] is not None,
                live_execution_requested=bool(scope_raw.get('live_execution_requested',False)),
            )
            await conn.execute(
                """insert into veto.enterprise_entitlements(
                     contract_id,contract_state,allowed_modules,max_users,max_accounts,max_assets,
                     api_requests_per_minute,live_execution_allowed,audit_rights,support_tier,sla,reasons,
                     methodology_version,computed_at)
                   values($1,$2,$3::jsonb,$4,$5,$6,$7,false,$8,$9,$10::jsonb,$11::jsonb,$12,now())
                   on conflict(contract_id) do update set
                     contract_state=excluded.contract_state,allowed_modules=excluded.allowed_modules,
                     max_users=excluded.max_users,max_accounts=excluded.max_accounts,max_assets=excluded.max_assets,
                     api_requests_per_minute=excluded.api_requests_per_minute,audit_rights=excluded.audit_rights,
                     support_tier=excluded.support_tier,sla=excluded.sla,reasons=excluded.reasons,
                     methodology_version=excluded.methodology_version,computed_at=excluded.computed_at""",
                contract_id,ent.contract_state,json.dumps(list(ent.allowed_modules)),ent.max_users,ent.max_accounts,
                ent.max_assets,ent.api_requests_per_minute,ent.audit_rights,ent.support_tier,
                json.dumps({
                    'availability_pct':ent.sla.availability_pct,
                    'decision_latency_ms_p95':ent.sla.decision_latency_ms_p95,
                    'data_freshness_seconds_p95':ent.sla.data_freshness_seconds_p95,
                    'support_response_minutes':ent.sla.support_response_minutes,
                }),json.dumps(list(ent.reasons)),ent.version,
            )
            written+=1
        return written


async def enterprise_contract_loop(pool: asyncpg.Pool, *, interval_seconds:int=1800)->None:
    while True:
        try:
            await recompute_enterprise_contracts(pool)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"enterprise-contract error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
