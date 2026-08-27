from __future__ import annotations

import asyncio
import json
from typing import Any

from .remediation_playbooks import recommend_remediation


async def recompute_remediation_recommendations(pool) -> int:
    async with pool.acquire() as conn:
        contracts = await conn.fetch("""
            with latest_health as (
              select distinct on (contract_id) contract_id,state,observed_inputs
              from veto.enterprise_customer_health order by contract_id,generated_at desc
            ), latest_renewal as (
              select distinct on (contract_id) contract_id,state,observed_inputs
              from veto.renewal_expansion_assessments order by contract_id,generated_at desc
            ), latest_sla as (
              select distinct on (contract_id) contract_id,state,entitlement_breaches
              from veto.enterprise_sla_assessments where window_hours=720 order by contract_id,generated_at desc
            ), latest_outcome as (
              select distinct on (workspace_id) workspace_id,mean_realized_net_edge_bps,positive_net_edge_rate,generated_at
              from veto.pilot_outcome_reports where attribution_status='ATTRIBUTED'
              order by workspace_id,window_days desc,generated_at desc
            )
            select c.contract_id,c.workspace_id,
                   h.state health_state,r.state renewal_state,s.state sla_state,
                   coalesce(s.entitlement_breaches,0) entitlement_breaches,
                   o.mean_realized_net_edge_bps,o.positive_net_edge_rate
            from veto.enterprise_contracts c
            left join latest_health h on h.contract_id=c.contract_id
            left join latest_renewal r on r.contract_id=c.contract_id
            left join latest_sla s on s.contract_id=c.contract_id
            left join latest_outcome o on o.workspace_id=c.workspace_id
            where c.status in ('ACTIVE','SUSPENDED','PENDING_SIGNATURE')
        """)
        created = 0
        for row in contracts:
            value_status = None
            edge = row["mean_realized_net_edge_bps"]
            pos = row["positive_net_edge_rate"]
            if edge is not None and pos is not None:
                if float(edge) < 0 or float(pos) < 0.4:
                    value_status = "NEGATIVE"
                elif float(edge) < 5 or float(pos) < 0.5:
                    value_status = "DETERIORATING"
                else:
                    value_status = "STABLE"
            snapshot: dict[str, Any] = {
                "health_state": row["health_state"],
                "renewal_state": row["renewal_state"],
                "sla_state": row["sla_state"],
                "entitlement_breaches": int(row["entitlement_breaches"] or 0),
                "value_status": value_status,
                "mean_realized_net_edge_bps": float(edge) if edge is not None else None,
                "positive_net_edge_rate": float(pos) if pos is not None else None,
            }
            rec = recommend_remediation(snapshot)
            if rec is None:
                continue
            source_json = json.dumps(snapshot, sort_keys=True, separators=(",", ":"))
            duplicate = await conn.fetchval("""
                select exists(
                  select 1 from veto.enterprise_remediation_recommendations
                  where contract_id=$1 and playbook_id=$2 and review_state in ('PROPOSED','ACCEPTED')
                    and source_snapshot=$3::jsonb
                )
            """, row["contract_id"], rec.playbook_id, source_json)
            if duplicate:
                continue
            await conn.execute("""
                update veto.enterprise_remediation_recommendations
                   set review_state='SUPERSEDED',reviewed_at=now(),review_note='Superseded by a newer source snapshot.'
                 where contract_id=$1 and playbook_id=$2 and review_state='PROPOSED'
            """, row["contract_id"], rec.playbook_id)
            await conn.execute("""
                insert into veto.enterprise_remediation_recommendations(
                  contract_id,playbook_id,severity,title,recommended_actions,evidence_required,
                  stop_conditions,confidence,source_snapshot,methodology_version
                ) values($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9::jsonb,$10)
            """, row["contract_id"], rec.playbook_id, rec.severity, rec.title,
                json.dumps(rec.recommended_actions), json.dumps(rec.evidence_required),
                json.dumps(rec.stop_conditions), rec.confidence, source_json, rec.methodology_version)
            created += 1
        return created


async def remediation_recommendation_loop(pool, interval_seconds: int = 900) -> None:
    while True:
        try:
            created = await recompute_remediation_recommendations(pool)
            if created:
                print(f"VETO remediation recommendations created: {created}")
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"remediation-recommendation error: {exc}")
        await asyncio.sleep(interval_seconds)
