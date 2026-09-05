from __future__ import annotations

import hashlib
import json
import os
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Iterable

from .admission_replay import AdmissionSnapshot, to_replay_observation
from .connection import open_connection
from .edge_validation import ReplayObservation, validate_edge
from .outcome_resolver import resolve_snapshot_outcome
from .walk_forward import WalkForwardPolicy, qualify_walk_forward


async def load_matured_admission_snapshots(dsn: str, *, horizon_seconds: int = 300, limit: int = 5000, model_version: str = "admission-v0.2", max_delay_seconds: int = 60) -> list[AdmissionSnapshot]:
    """Load unresolved snapshots old enough for outcome resolution; fail closed if storage is absent."""
    conn = await open_connection(dsn)
    try:
        if not await conn.fetchval("select to_regclass('veto.admission_replay_snapshots')"):
            return []
        rows = await conn.fetch(
            """
            select s.symbol,s.event_ts,s.model_version,s.decision,s.score,s.confidence,
                   s.estimated_cost_bps,s.regime,s.evidence->>'candidate_direction' as candidate_direction,
                   coalesce(s.forward_return_bps,
                     round(((future.mid_price-entry.mid_price)/entry.mid_price*10000)::numeric,4)) as forward_return_bps
              from (
                select * from veto.admission_replay_snapshots
                 where event_ts <= now() - ($1::int * interval '1 second') and model_version=$3
                 order by event_ts desc,id desc limit $2
              ) s
              left join lateral (
                select mid_price from veto.feature_snapshots
                 where symbol=s.symbol and event_ts<=s.event_ts
                   and event_ts>=s.event_ts-interval '30 seconds' and mid_price>0
                 order by event_ts desc limit 1
              ) entry on s.forward_return_bps is null
              left join lateral (
                select mid_price from veto.feature_snapshots
                 where symbol=s.symbol and event_ts>=s.event_ts+($1::int*interval '1 second')
                   and event_ts<=s.event_ts+(($1::int+$4::int)*interval '1 second') and mid_price>0
                 order by event_ts asc limit 1
              ) future on s.forward_return_bps is null
             order by s.event_ts asc,s.symbol asc
            """,
            horizon_seconds,
            limit,
            model_version,
            max_delay_seconds,
        )
        return [AdmissionSnapshot(**dict(row)) for row in rows]
    finally:
        await conn.close()


async def resolve_matured_outcomes(dsn: str, snapshots: Iterable[AdmissionSnapshot], *, horizon_seconds: int = 300, max_delay_seconds: int = 60) -> list[AdmissionSnapshot]:
    resolved: list[AdmissionSnapshot] = []
    for snapshot in snapshots:
        if snapshot.forward_return_bps is not None:
            resolved.append(snapshot)
            continue
        observed = await resolve_snapshot_outcome(dsn, snapshot, horizon_seconds=horizon_seconds, max_delay_seconds=max_delay_seconds)
        if observed is not None:
            resolved.append(observed)
    return resolved


async def persist_resolved_outcomes(dsn: str, snapshots: Iterable[AdmissionSnapshot]) -> int:
    rows = list(snapshots)
    if not rows:
        return 0
    conn = await open_connection(dsn)
    try:
        if not await conn.fetchval("select to_regclass('veto.admission_replay_snapshots')"):
            return 0
        return await conn.fetchval("""
            with changed as (
              update veto.admission_replay_snapshots s
                 set forward_return_bps=u.forward_return_bps,resolved_at=now()
                from unnest($1::text[],$2::timestamptz[],$3::text[],$4::numeric[])
                  u(symbol,event_ts,model_version,forward_return_bps)
               where s.symbol=u.symbol and s.event_ts=u.event_ts and s.model_version=u.model_version
                 and s.forward_return_bps is null
              returning 1
            ) select count(*) from changed
        """, [row.symbol for row in rows],
             [datetime.fromisoformat(str(row.event_ts).replace('Z','+00:00')) for row in rows],
             [row.model_version for row in rows], [row.forward_return_bps for row in rows])
    finally:
        await conn.close()


def build_qualification_payload(observations: Iterable[ReplayObservation], *, model_version: str, horizon: str, policy: WalkForwardPolicy | None = None) -> dict:
    rows = list(observations)
    edge = validate_edge(rows)
    qualification = qualify_walk_forward(rows, policy)
    return {
        "report_type": "proof_of_edge_v2",
        "model_version": model_version,
        "horizon": horizon,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "sample_size": len(rows),
        "edge": asdict(edge),
        "walk_forward": asdict(qualification),
        "execution_enabled": False,
    }


async def persist_qualification_payload(dsn: str, payload: dict) -> None:
    conn = await open_connection(dsn)
    try:
        await conn.execute(
            """
            insert into veto.backtest_runs(model_version,symbol_universe,start_ts,end_ts,metrics,config,status)
            values($1,$4::text[],$5,$6,$2::jsonb,$3::jsonb,'completed')
            """,
            payload["model_version"],
            json.dumps({"edge": payload["edge"], "walk_forward": payload["walk_forward"]}),
            json.dumps({
                "type": payload["report_type"],
                "horizon": payload["horizon"],
                "sample_size": payload["sample_size"],
                "automatic": True,
                "directional": True,
                "cost_adjusted": True,
                "execution_enabled": False,
                "provenance": payload["provenance"],
            }),
            payload["provenance"]["symbols"],
            datetime.fromisoformat(payload["provenance"]["start_ts"]),
            datetime.fromisoformat(payload["provenance"]["end_ts"]),
        )
    finally:
        await conn.close()


async def run_proof_pipeline(dsn: str, *, model_version: str = "admission-v1", horizon_seconds: int = 300, max_delay_seconds: int = 60, limit: int = 5000, policy: WalkForwardPolicy | None = None) -> dict:
    matured = await load_matured_admission_snapshots(dsn, horizon_seconds=horizon_seconds, limit=limit, model_version=model_version, max_delay_seconds=max_delay_seconds)
    relevant = [row for row in matured if row.model_version == model_version]
    resolved = [row for row in relevant if row.forward_return_bps is not None]
    await persist_resolved_outcomes(dsn, resolved)
    observations = [to_replay_observation(row) for row in resolved if row.forward_return_bps is not None]
    payload = build_qualification_payload(observations, model_version=model_version, horizon=f"{horizon_seconds}s", policy=policy)
    payload["provenance"] = qualification_provenance(resolved, horizon_seconds=horizon_seconds, max_delay_seconds=max_delay_seconds)
    # No observations is an explicit pending dataset, never a completed backtest.
    if resolved:
        await persist_qualification_payload(dsn, payload)
    return payload


def qualification_provenance(snapshots: Iterable[AdmissionSnapshot], *, horizon_seconds: int, max_delay_seconds: int) -> dict:
    rows = sorted(snapshots, key=lambda row: (str(row.event_ts), row.symbol, row.model_version))
    serialized = json.dumps([row.to_dict() for row in rows], sort_keys=True, separators=(",", ":"), allow_nan=False)
    return {
        "methodology_version": "observed-admission-proof-v3",
        "source": "veto.admission_replay_snapshots + veto.feature_snapshots",
        "dataset_sha256": hashlib.sha256(serialized.encode()).hexdigest(),
        "symbols": sorted({row.symbol for row in rows}),
        "start_ts": rows[0].event_ts if rows else None,
        "end_ts": rows[-1].event_ts if rows else None,
        "horizon_seconds": horizon_seconds,
        "max_future_delay_seconds": max_delay_seconds,
        "max_entry_age_seconds": 30,
        "release_sha": os.getenv("RAILWAY_GIT_COMMIT_SHA") or os.getenv("VETO_RELEASE_SHA") or None,
        "cost_basis": "snapshot estimated spread and slippage; historical records may omit venue fees",
        "limitations": ["Observed overlapping market returns, not executable portfolio PnL.",
                        "Missing candidate direction excludes veto attribution.",
                        "Historical snapshot costs do not establish fee-complete strategy returns."],
        "execution_enabled": False,
    }
