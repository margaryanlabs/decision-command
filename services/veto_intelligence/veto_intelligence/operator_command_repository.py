from __future__ import annotations

from dataclasses import dataclass

import asyncpg


@dataclass(slots=True, frozen=True)
class OperatorCommandRow:
    contract_id: str
    organization_name: str
    contract_status: str
    operator_queue: str
    operator_priority: int
    health_state: str | None
    renewal_state: str | None
    sla_state: str | None
    recommended_operator_action: str | None


async def fetch_operator_queue(
    pool: asyncpg.Pool,
    *,
    limit: int = 100,
    queues: tuple[str, ...] | None = None,
) -> tuple[OperatorCommandRow, ...]:
    """Service-side global enterprise queue. Never expose through member-scoped client RPCs."""
    if limit < 1 or limit > 500:
        raise ValueError("limit must be between 1 and 500")
    allowed={"CRITICAL_TODAY","SLA_BREACH","AT_RISK","RENEWAL_DUE","EXPANSION_READY","RENEWAL_READY","MONITOR"}
    selected=tuple(dict.fromkeys(q.upper() for q in (queues or ()) if q))
    unknown=set(selected)-allowed
    if unknown:
        raise ValueError("unknown operator queue: " + ", ".join(sorted(unknown)))
    async with pool.acquire() as conn:
        exists=await conn.fetchval("select to_regclass('veto.enterprise_operator_command_center')")
        if not exists:
            return ()
        rows=await conn.fetch(
            """select contract_id,organization_name,contract_status,operator_queue,operator_priority,
                      health_state,renewal_state,sla_state,recommended_operator_action
               from veto.enterprise_operator_command_center
               where ($1::text[] is null or operator_queue=any($1::text[]))
               order by operator_priority desc, organization_name asc
               limit $2""",
            None if not selected else list(selected),limit,
        )
    return tuple(OperatorCommandRow(
        contract_id=str(r["contract_id"]),
        organization_name=str(r["organization_name"]),
        contract_status=str(r["contract_status"]),
        operator_queue=str(r["operator_queue"]),
        operator_priority=int(r["operator_priority"]),
        health_state=None if r["health_state"] is None else str(r["health_state"]),
        renewal_state=None if r["renewal_state"] is None else str(r["renewal_state"]),
        sla_state=None if r["sla_state"] is None else str(r["sla_state"]),
        recommended_operator_action=None if r["recommended_operator_action"] is None else str(r["recommended_operator_action"]),
    ) for r in rows)
