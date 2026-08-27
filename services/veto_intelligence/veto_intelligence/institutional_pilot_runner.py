from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

import asyncpg

from .institutional_pilot import evaluate_pilot_readiness


async def _exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def recompute_pilot_snapshots(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await _exists(conn, "veto.pilot_workspaces"):
            return 0
        workspaces = await conn.fetch("select * from veto.pilot_workspaces where status='ACTIVE'")
        written = 0
        for workspace in workspaces:
            model_version = str(workspace["model_version"])
            latest_decisions = []
            if await _exists(conn, "veto.decision_records"):
                rows = await conn.fetch(
                    """select decision_id::text,created_at,instrument_id,direction,decision,confidence
                       from veto.decision_records order by created_at desc limit 12"""
                )
                latest_decisions = [dict(r) | {"created_at": r["created_at"].isoformat()} for r in rows]

            intelligence = {}
            if await _exists(conn, "veto.intelligence_assessments"):
                row = await conn.fetchrow(
                    """select generated_at,overall_coverage,confidence,warning_state,decision_impact,
                              critical_findings,key_unknowns
                       from veto.intelligence_assessments order by generated_at desc limit 1"""
                )
                if row:
                    intelligence = dict(row)
                    intelligence["generated_at"] = row["generated_at"].isoformat()

            allocation = {}
            if await _exists(conn, "veto.capital_allocation_assessments"):
                row = await conn.fetchrow(
                    """select assessed_at,instrument_id,state,proposed_notional_usd,maximum_notional_usd,binding_constraint
                       from veto.capital_allocation_assessments order by assessed_at desc limit 1"""
                )
                if row:
                    allocation = dict(row); allocation["assessed_at"] = row["assessed_at"].isoformat()

            execution = {}
            if await _exists(conn, "veto.execution_plans"):
                row = await conn.fetchrow(
                    """select created_at,instrument_id,state,requested_notional_usd,routable_notional_usd,
                              expected_edge_bps,weighted_cost_bps,venue_slices,reasons
                       from veto.execution_plans order by created_at desc limit 1"""
                )
                if row:
                    execution = dict(row); execution["created_at"] = row["created_at"].isoformat()

            quality = {}
            quality_status = None
            if await _exists(conn, "veto.decision_quality_scorecards"):
                row = await conn.fetchrow(
                    """select computed_at,sample_status,n_closed_loop,overall_score,
                              calibration_score,coverage_score,net_edge_score,veto_quality_score,
                              execution_score,regime_robustness_score,weaknesses,raw_metrics
                       from veto.decision_quality_scorecards
                       where model_version=$1 order by computed_at desc limit 1""",
                    model_version,
                )
                if row:
                    quality = dict(row); quality["computed_at"] = row["computed_at"].isoformat()
                    quality_status = "QUALIFIED" if str(row["sample_status"]) == "OBSERVED" else "INSUFFICIENT"
                    quality["status"] = quality_status
                    quality["verified_decisions"] = int(row["n_closed_loop"] or 0)

            passport = {}
            passport_state = None
            if await _exists(conn, "veto.model_passports"):
                row = await conn.fetchrow(
                    """select generated_at,trust_state,proof_status,decision_quality_score,verified_decisions,
                              regimes_observed,known_weaknesses,component_scores
                       from veto.model_passports where model_version=$1 order by generated_at desc limit 1""",
                    model_version,
                )
                if row:
                    passport = dict(row); passport["generated_at"] = row["generated_at"].isoformat(); passport_state = str(row["trust_state"])

            diligence = {}
            diligence_state = None
            if await _exists(conn, "veto.due_diligence_packs"):
                row = await conn.fetchrow(
                    """select generated_at,readiness,completeness_pct,critical_gaps,sections
                       from veto.due_diligence_packs where model_version=$1 order by generated_at desc limit 1""",
                    model_version,
                )
                if row:
                    diligence = dict(row); diligence["generated_at"] = row["generated_at"].isoformat()
                    diligence["state"] = str(row["readiness"])
                    diligence_state = "READY_FOR_DILIGENCE" if str(row["readiness"]) == "READY" else "REVIEWABLE" if str(row["readiness"]) == "REVIEWABLE" else "INCOMPLETE"

            runtime_state = "OFFLINE"
            if await _exists(conn, "veto.signal_observations"):
                ts = await conn.fetchval("select max(created_at) from veto.signal_observations")
                if ts:
                    age = (datetime.now(timezone.utc) - ts).total_seconds()
                    runtime_state = "LIVE" if age <= 30 else "DEGRADED" if age <= 300 else "OFFLINE"

            readiness = evaluate_pilot_readiness(
                runtime_state=runtime_state,
                passport_trust_state=passport_state,
                due_diligence_state=diligence_state,
                decision_quality_status=quality_status,
            )
            limitations = list(readiness.reasons) + ["paper_only", "no_live_execution", "sanitized_evidence"]
            await conn.execute(
                """insert into veto.pilot_workspace_snapshots(
                       workspace_id,runtime_state,pilot_state,latest_decisions,intelligence_summary,
                       allocation_summary,execution_summary,decision_quality,model_passport,due_diligence,limitations)
                   values($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb)""",
                workspace["workspace_id"], runtime_state, readiness.state,
                json.dumps(latest_decisions, default=str), json.dumps(intelligence, default=str),
                json.dumps(allocation, default=str), json.dumps(execution, default=str),
                json.dumps(quality, default=str), json.dumps(passport, default=str),
                json.dumps(diligence, default=str), json.dumps(limitations),
            )
            written += 1
        return written


async def institutional_pilot_loop(pool: asyncpg.Pool, *, interval_seconds: int = 30) -> None:
    while True:
        try:
            await recompute_pilot_snapshots(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"institutional-pilot error: {exc}")
        await asyncio.sleep(interval_seconds)
