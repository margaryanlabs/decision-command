from __future__ import annotations

import asyncio

import asyncpg

from .decision_evidence_passport_runner import recompute_decision_evidence_passports
from .decision_trace import compute_net_edge
from .edge_attribution import attribute_edge


async def reconcile_decision_traces(pool: asyncpg.Pool, *, limit: int = 500) -> int:
    """Progressively reconcile persisted decision, sizing, execution and outcome artifacts.

    All joins are by decision_id. Missing downstream stages are allowed. The trace
    becomes richer as later artifacts arrive; historical attribution events are
    append-only whenever the visible trace state materially changes.
    """
    updated = 0
    async with pool.acquire() as conn:
        decisions = await conn.fetch(
            """
            select d.decision_id::text as decision_id,
                   d.decision as decision_state
            from veto.decision_records d
            order by d.created_at desc
            limit $1
            """,
            limit,
        )
        for d in decisions:
            decision_id = d["decision_id"]
            allocation = await conn.fetchrow(
                """select allocation_id::text,maximum_notional_usd::float
                   from veto.capital_allocation_assessments
                   where decision_id=$1::uuid
                   order by assessed_at desc limit 1""",
                decision_id,
            )
            plan = await conn.fetchrow(
                """select execution_plan_id::text,weighted_cost_bps::float,expected_edge_bps::float
                   from veto.execution_plans
                   where decision_id=$1::uuid
                   order by created_at desc limit 1""",
                decision_id,
            )
            execution = await conn.fetchrow(
                """select outcome_id::text,realized_cost_bps::float
                   from veto.execution_outcomes
                   where decision_id=$1::uuid
                   order by observed_at desc limit 1""",
                decision_id,
            )
            market = await conn.fetchrow(
                """select outcome_id::text,signed_return_bps::float
                   from veto.decision_outcomes
                   where decision_id=$1::uuid
                   order by observed_at desc limit 1""",
                decision_id,
            )
            fio = await conn.fetchrow(
                """select assessment_id::text
                   from veto.intelligence_assessments
                   where decision_id=$1::uuid
                   order by generated_at desc limit 1""",
                decision_id,
            )

            expected_edge = plan["expected_edge_bps"] if plan else None
            predicted_cost = plan["weighted_cost_bps"] if plan else None
            realized_cost = execution["realized_cost_bps"] if execution else None
            forward_return = market["signed_return_bps"] if market else None
            net_edge, edge_stage = compute_net_edge(
                expected_edge_bps=expected_edge,
                predicted_execution_cost_bps=predicted_cost,
                realized_execution_cost_bps=realized_cost,
                forward_return_bps=forward_return,
            )
            trace_id = await conn.fetchval(
                """insert into veto.decision_execution_traces(
                       decision_id,intelligence_assessment_id,allocation_assessment_id,
                       execution_plan_id,execution_outcome_id,market_outcome_id,
                       updated_at,decision_state,expected_edge_bps,approved_notional_usd,
                       predicted_execution_cost_bps,realized_execution_cost_bps,
                       forward_return_bps,net_edge_bps,edge_stage)
                   values($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,now(),$7,$8,$9,$10,$11,$12,$13,$14)
                   on conflict(decision_id) do update set
                       intelligence_assessment_id=excluded.intelligence_assessment_id,
                       allocation_assessment_id=excluded.allocation_assessment_id,
                       execution_plan_id=excluded.execution_plan_id,
                       execution_outcome_id=excluded.execution_outcome_id,
                       market_outcome_id=excluded.market_outcome_id,
                       updated_at=excluded.updated_at,
                       decision_state=excluded.decision_state,
                       expected_edge_bps=excluded.expected_edge_bps,
                       approved_notional_usd=excluded.approved_notional_usd,
                       predicted_execution_cost_bps=excluded.predicted_execution_cost_bps,
                       realized_execution_cost_bps=excluded.realized_execution_cost_bps,
                       forward_return_bps=excluded.forward_return_bps,
                       net_edge_bps=excluded.net_edge_bps,
                       edge_stage=excluded.edge_stage
                   returning trace_id::text""",
                decision_id,
                fio["assessment_id"] if fio else None,
                allocation["allocation_id"] if allocation else None,
                plan["execution_plan_id"] if plan else None,
                execution["outcome_id"] if execution else None,
                market["outcome_id"] if market else None,
                d["decision_state"],
                expected_edge,
                allocation["maximum_notional_usd"] if allocation else None,
                predicted_cost,
                realized_cost,
                forward_return,
                net_edge,
                edge_stage,
            )

            attribution = attribute_edge(
                expected_edge_bps=expected_edge,
                predicted_cost_bps=predicted_cost,
                realized_cost_bps=realized_cost,
                forward_return_bps=forward_return,
            )
            latest = await conn.fetchrow(
                """select expected_edge_bps::float,predicted_cost_bps::float,realized_cost_bps::float,
                          forward_return_bps::float,execution_surprise_bps::float,forecast_error_bps::float,
                          realized_net_edge_bps::float,dominant_loss_stage
                   from veto.edge_attribution_events
                   where trace_id=$1::uuid order by observed_at desc limit 1""",
                trace_id,
            )
            snapshot = (
                attribution.expected_edge_bps, attribution.predicted_cost_bps,
                attribution.realized_cost_bps, attribution.forward_return_bps,
                attribution.execution_surprise_bps, attribution.forecast_error_bps,
                attribution.realized_net_edge_bps, attribution.dominant_loss_stage,
            )
            latest_snapshot = tuple(latest.values()) if latest else None
            if latest_snapshot != snapshot:
                await conn.execute(
                    """insert into veto.edge_attribution_events(
                           trace_id,expected_edge_bps,predicted_cost_bps,realized_cost_bps,
                           forward_return_bps,execution_surprise_bps,forecast_error_bps,
                           realized_net_edge_bps,dominant_loss_stage)
                       values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9)""",
                    trace_id,*snapshot,
                )
            updated += 1
    return updated


async def decision_trace_loop(pool: asyncpg.Pool, *, interval_seconds: int = 60) -> None:
    while True:
        try:
            await reconcile_decision_traces(pool)
            await recompute_decision_evidence_passports(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"decision-trace error: {exc}")
        await asyncio.sleep(interval_seconds)
