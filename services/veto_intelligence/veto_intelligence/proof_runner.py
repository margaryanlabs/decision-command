from __future__ import annotations

import asyncio
import json

from .connection import open_connection
from .model_eligibility import ProofState, evaluate_model_revocation
from .proof_degradation import ProofPoint, assess_degradation
from .proof_pipeline import run_proof_pipeline


def _obj(value):
    if value is None:
        return {}
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return {}
    return dict(value)


async def _load_proof_history(dsn: str, model_version: str, limit: int = 4) -> list[ProofPoint]:
    conn = await open_connection(dsn)
    try:
        rows = await conn.fetch(
            """
            select metrics
              from veto.backtest_runs
             where model_version=$1 and config->>'type'='proof_of_edge_v2' and status='completed'
             order by end_ts desc
             limit $2
            """,
            model_version,
            limit,
        )
    finally:
        await conn.close()
    points: list[ProofPoint] = []
    for row in reversed(rows):
        metrics = _obj(row["metrics"])
        edge = _obj(metrics.get("edge"))
        wf = _obj(metrics.get("walk_forward"))
        enter = _obj(edge.get("enter"))
        points.append(
            ProofPoint(
                expectancy_bps=enter.get("expectancy_bps"),
                profit_factor=edge.get("profit_factor"),
                max_drawdown_bps=edge.get("max_drawdown_bps"),
                calibration_error=edge.get("confidence_calibration_error"),
                stable_regimes=int(wf.get("stable_regimes") or 0),
                weak_regimes=tuple(wf.get("weak_regimes") or ()),
            )
        )
    return points


async def persist_revocation_incident(dsn: str, payload: dict) -> str:
    wf = _obj(payload.get("walk_forward"))
    edge = _obj(payload.get("edge"))
    enter = _obj(edge.get("enter"))
    history = await _load_proof_history(dsn, payload["model_version"])
    degradation = assess_degradation(history).state
    state = ProofState(
        verdict=wf.get("verdict"),
        sample_size=int(payload.get("sample_size") or 0),
        expectancy_bps=enter.get("expectancy_bps"),
        profit_factor=edge.get("profit_factor"),
        max_drawdown_bps=edge.get("max_drawdown_bps"),
        calibration_error=edge.get("confidence_calibration_error"),
        stable_regimes=int(wf.get("stable_regimes") or 0),
        degradation=degradation,
    )
    decision = evaluate_model_revocation(state)

    conn = await open_connection(dsn)
    try:
        if not await conn.fetchval("select to_regclass('public.veto_model_revocation_incidents')"):
            return decision.state
        previous = await conn.fetchval(
            """
            select incident_state
              from public.veto_model_revocation_incidents
             where model_version=$1
             order by observed_at desc
             limit 1
            """,
            payload["model_version"],
        )
        if previous == decision.state:
            return decision.state
        await conn.execute(
            """
            insert into public.veto_model_revocation_incidents(
              model_version,incident_state,reasons,rollback_recommended,proof_verdict,degradation_state,
              sample_size,expectancy_bps,profit_factor,max_drawdown_bps,calibration_error,stable_regimes
            ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
            """,
            payload["model_version"],
            decision.state,
            decision.reasons,
            decision.rollback_recommended,
            state.verdict,
            degradation,
            state.sample_size,
            state.expectancy_bps,
            state.profit_factor,
            state.max_drawdown_bps,
            state.calibration_error,
            state.stable_regimes,
        )
        return decision.state
    finally:
        await conn.close()


async def proof_loop(dsn: str, interval_seconds: int = 300) -> None:
    while True:
        try:
            payload = await run_proof_pipeline(
                dsn,
                model_version="admission-v0.1",
                horizon_seconds=300,
            )
            verdict = payload.get("walk_forward", {}).get("verdict", "WATCH")
            revocation = await persist_revocation_incident(dsn, payload)
            print(
                f"proof-of-edge sample={payload.get('sample_size', 0)} "
                f"verdict={verdict} revocation={revocation}"
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"proof-of-edge error: {exc}")
        await asyncio.sleep(interval_seconds)
