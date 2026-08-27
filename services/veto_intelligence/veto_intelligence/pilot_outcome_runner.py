from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone

import asyncpg

from .pilot_outcome_report import PilotDecisionOutcome, summarize_pilot_outcomes


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def attribute_member_decisions(conn: asyncpg.Connection) -> int:
    """Create auditable pilot attribution only when the decision owner is an explicit workspace member."""
    if not await _exists(conn,"veto.pilot_decision_attributions"):
        return 0
    status=await conn.execute(
        """insert into veto.pilot_decision_attributions(
               workspace_id,decision_id,attribution_source,attribution_reference)
           select w.workspace_id,d.decision_id,'PILOT_MEMBER_DECISION',
                  'member:'||m.user_id::text||':model:'||w.model_version
           from veto.pilot_workspaces w
           join veto.pilot_workspace_members m on m.workspace_id=w.workspace_id
           join veto.decision_records d on d.user_id=m.user_id
           where w.status in ('ACTIVE','PAUSED')
             and d.model_version=w.model_version
             and d.created_at>=w.starts_at
             and (w.ends_at is null or d.created_at<=w.ends_at)
           on conflict(workspace_id,decision_id) do nothing"""
    )
    tail=status.rsplit(" ",1)[-1]
    return int(tail) if tail.isdigit() else 0


async def recompute_pilot_outcome_reports(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await _exists(conn, "veto.pilot_outcome_reports"):
            return 0
        await attribute_member_decisions(conn)
        workspaces=await conn.fetch("select workspace_id,starts_at,ends_at from veto.pilot_workspaces where status in ('ACTIVE','PAUSED')")
        written=0
        for workspace in workspaces:
            workspace_id=workspace["workspace_id"]
            for days in (7,30,90):
                now=datetime.now(timezone.utc)
                start=max(workspace["starts_at"], now-timedelta(days=days))
                end=min(workspace["ends_at"], now) if workspace["ends_at"] else now
                attributed=int(await conn.fetchval(
                    """select count(*) from veto.pilot_decision_attributions a
                       join veto.decision_records d on d.decision_id=a.decision_id
                       where a.workspace_id=$1 and d.created_at between $2 and $3""",
                    workspace_id,start,end,
                ) or 0)
                rows=[]
                if attributed>0:
                    rows=await conn.fetch(
                        """select d.decision,
                                  o.signed_return_bps,
                                  c.classification as counterfactual,
                                  t.net_edge_bps as realized_net_edge_bps,
                                  t.realized_execution_cost_bps
                           from veto.pilot_decision_attributions a
                           join veto.decision_records d on d.decision_id=a.decision_id
                           left join lateral (
                             select * from veto.decision_outcomes x
                             where x.decision_id=d.decision_id and x.horizon='24h'
                             order by x.observed_at desc limit 1
                           ) o on true
                           left join lateral (
                             select classification from veto.counterfactual_outcomes x
                             where x.decision_id=d.decision_id
                               and (o.outcome_id is null or x.outcome_id=o.outcome_id)
                             order by x.created_at desc limit 1
                           ) c on true
                           left join veto.decision_execution_traces t on t.decision_id=d.decision_id
                           where a.workspace_id=$1 and d.created_at between $2 and $3
                           order by d.created_at asc""",
                        workspace_id,start,end,
                    )
                summary=summarize_pilot_outcomes(
                    [PilotDecisionOutcome(
                        decision=str(r["decision"]),
                        signed_return_bps=None if r["signed_return_bps"] is None else float(r["signed_return_bps"]),
                        counterfactual=None if r["counterfactual"] is None else str(r["counterfactual"]),
                        realized_net_edge_bps=None if r["realized_net_edge_bps"] is None else float(r["realized_net_edge_bps"]),
                        realized_execution_cost_bps=None if r["realized_execution_cost_bps"] is None else float(r["realized_execution_cost_bps"]),
                    ) for r in rows],
                    attributed_decisions=attributed,
                )
                await conn.execute(
                    """insert into veto.pilot_outcome_reports(
                         workspace_id,window_days,attribution_status,attributed_decisions,verified_24h_outcomes,
                         enter_count,wait_count,veto_count,true_veto_count,false_veto_count,
                         true_approval_count,false_approval_count,avoided_loss_bps,missed_opportunity_bps,
                         mean_signed_outcome_bps,mean_realized_net_edge_bps,positive_net_edge_rate,
                         mean_execution_cost_bps,limitations,methodology_version,generated_at)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20,now())
                       on conflict(workspace_id,window_days,methodology_version) do update set
                         generated_at=excluded.generated_at,attribution_status=excluded.attribution_status,
                         attributed_decisions=excluded.attributed_decisions,verified_24h_outcomes=excluded.verified_24h_outcomes,
                         enter_count=excluded.enter_count,wait_count=excluded.wait_count,veto_count=excluded.veto_count,
                         true_veto_count=excluded.true_veto_count,false_veto_count=excluded.false_veto_count,
                         true_approval_count=excluded.true_approval_count,false_approval_count=excluded.false_approval_count,
                         avoided_loss_bps=excluded.avoided_loss_bps,missed_opportunity_bps=excluded.missed_opportunity_bps,
                         mean_signed_outcome_bps=excluded.mean_signed_outcome_bps,
                         mean_realized_net_edge_bps=excluded.mean_realized_net_edge_bps,
                         positive_net_edge_rate=excluded.positive_net_edge_rate,
                         mean_execution_cost_bps=excluded.mean_execution_cost_bps,limitations=excluded.limitations""",
                    workspace_id,days,summary.attribution_status,summary.attributed_decisions,summary.verified_24h_outcomes,
                    summary.enter_count,summary.wait_count,summary.veto_count,summary.true_veto_count,summary.false_veto_count,
                    summary.true_approval_count,summary.false_approval_count,summary.avoided_loss_bps,summary.missed_opportunity_bps,
                    summary.mean_signed_outcome_bps,summary.mean_realized_net_edge_bps,summary.positive_net_edge_rate,
                    summary.mean_execution_cost_bps,json.dumps(list(summary.limitations)),summary.methodology_version,
                )
                written+=1
        return written


async def pilot_outcome_loop(pool: asyncpg.Pool, *, interval_seconds: int=900) -> None:
    while True:
        try:
            await recompute_pilot_outcome_reports(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"pilot-outcome-report error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
