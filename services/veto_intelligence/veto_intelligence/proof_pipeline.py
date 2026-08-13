from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Iterable

from .admission_replay import AdmissionSnapshot, to_replay_observation
from .connection import open_connection
from .edge_validation import ReplayObservation, validate_edge
from .outcome_resolver import resolve_snapshot_outcome
from .walk_forward import WalkForwardPolicy, qualify_walk_forward


async def load_matured_admission_snapshots(dsn: str, *, horizon_seconds: int = 300, limit: int = 5000) -> list[AdmissionSnapshot]:
    """Load unresolved snapshots old enough for outcome resolution; fail closed if storage is absent."""
    conn = await open_connection(dsn)
    try:
        if not await conn.fetchval("select to_regclass('veto.admission_replay_snapshots')"):
            return []
        rows = await conn.fetch(
            """
            select symbol,event_ts,model_version,decision,score,confidence,
                   estimated_cost_bps,regime,forward_return_bps
              from veto.admission_replay_snapshots
             where event_ts <= now() - ($1::int * interval '1 second')
             order by event_ts asc
             limit $2
            """,
            horizon_seconds,
            limit,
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
        changed = 0
        for snapshot in rows:
            status = await conn.execute(
                """
                update veto.admission_replay_snapshots
                   set forward_return_bps=$4, resolved_at=now()
                 where symbol=$1 and event_ts=$2 and model_version=$3
                   and forward_return_bps is null
                """,
                snapshot.symbol,
                datetime.fromisoformat(snapshot.event_ts.replace('Z', '+00:00')),
                snapshot.model_version,
                snapshot.forward_return_bps,
            )
            if status.endswith("1"):
                changed += 1
        return changed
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
            values($1,array[]::text[],now()-interval '30 days',now(),$2::jsonb,$3::jsonb,'completed')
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
            }),
        )
    finally:
        await conn.close()


async def run_proof_pipeline(dsn: str, *, model_version: str = "admission-v1", horizon_seconds: int = 300, max_delay_seconds: int = 60, limit: int = 5000, policy: WalkForwardPolicy | None = None) -> dict:
    matured = await load_matured_admission_snapshots(dsn, horizon_seconds=horizon_seconds, limit=limit)
    relevant = [row for row in matured if row.model_version == model_version]
    resolved = await resolve_matured_outcomes(dsn, relevant, horizon_seconds=horizon_seconds, max_delay_seconds=max_delay_seconds)
    await persist_resolved_outcomes(dsn, resolved)
    observations = [to_replay_observation(row) for row in resolved if row.forward_return_bps is not None]
    payload = build_qualification_payload(observations, model_version=model_version, horizon=f"{horizon_seconds}s", policy=policy)
    await persist_qualification_payload(dsn, payload)
    return payload
