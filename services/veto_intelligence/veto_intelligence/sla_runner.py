from __future__ import annotations

import asyncio
import json
from statistics import mean

import asyncpg

from .sla_observability import SlaObserved, SlaTargets, assess_sla


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


def _json(value):
    if isinstance(value, str):
        try:
            return json.loads(value)
        except Exception:
            return {}
    return value or {}


async def _observed_for_window(conn: asyncpg.Connection, contract_id, hours: int) -> SlaObserved:
    rows = await conn.fetch(
        """select availability_pct,decision_latency_p95_ms,data_freshness_p95_seconds,
                  support_response_minutes,entitlement_breach_count
           from veto.enterprise_sla_samples
           where contract_id=$1 and observed_at >= now()-make_interval(hours=>$2)
           order by observed_at""",
        contract_id,hours,
    )
    if not rows:
        return SlaObserved(None,None,None,None,0)

    def avg(field: str):
        vals=[float(r[field]) for r in rows if r[field] is not None]
        return None if not vals else mean(vals)

    return SlaObserved(
        availability_pct=avg("availability_pct"),
        decision_latency_p95_ms=avg("decision_latency_p95_ms"),
        data_freshness_p95_seconds=avg("data_freshness_p95_seconds"),
        support_response_minutes=avg("support_response_minutes"),
        entitlement_breach_count=sum(int(r["entitlement_breach_count"] or 0) for r in rows),
    )


async def recompute_enterprise_sla(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await _exists(conn,"veto.enterprise_sla_assessments"):
            return 0
        contracts=await conn.fetch(
            """select c.contract_id,e.sla
               from veto.enterprise_contracts c
               join veto.enterprise_entitlements e on e.contract_id=c.contract_id
               where c.status in ('ACTIVE','SUSPENDED','PENDING_SIGNATURE','DRAFT')"""
        )
        written=0
        for contract in contracts:
            sla=_json(contract["sla"])
            targets=SlaTargets(
                availability_pct=float(sla.get("availability_pct",99.0)),
                decision_latency_p95_ms=float(sla.get("decision_latency_p95_ms",2000)),
                data_freshness_p95_seconds=float(sla.get("data_freshness_p95_seconds",120)),
                support_response_minutes=float(sla.get("support_response_minutes",1440)),
            )
            for hours in (1,24,168,720):
                observed=await _observed_for_window(conn,contract["contract_id"],hours)
                result=assess_sla(targets,observed)
                await conn.execute(
                    """insert into veto.enterprise_sla_assessments(
                         contract_id,window_hours,state,availability_pct,decision_latency_p95_ms,
                         data_freshness_p95_seconds,support_response_minutes,entitlement_breach_count,
                         breached_metrics,warnings,service_credit_eligible,renewal_risk,methodology_version,generated_at)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13,now())
                       on conflict(contract_id,window_hours,methodology_version) do update set
                         generated_at=excluded.generated_at,state=excluded.state,
                         availability_pct=excluded.availability_pct,
                         decision_latency_p95_ms=excluded.decision_latency_p95_ms,
                         data_freshness_p95_seconds=excluded.data_freshness_p95_seconds,
                         support_response_minutes=excluded.support_response_minutes,
                         entitlement_breach_count=excluded.entitlement_breach_count,
                         breached_metrics=excluded.breached_metrics,warnings=excluded.warnings,
                         service_credit_eligible=excluded.service_credit_eligible,renewal_risk=excluded.renewal_risk""",
                    contract["contract_id"],hours,result.state,
                    observed.availability_pct,observed.decision_latency_p95_ms,
                    observed.data_freshness_p95_seconds,observed.support_response_minutes,
                    observed.entitlement_breach_count,json.dumps(list(result.breached_metrics)),
                    json.dumps(list(result.warnings)),result.service_credit_eligible,
                    result.renewal_risk,result.methodology_version,
                )
                written+=1
        return written


async def sla_observability_loop(pool: asyncpg.Pool, *, interval_seconds: int=300) -> None:
    while True:
        try:
            await recompute_enterprise_sla(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"sla-observability error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
