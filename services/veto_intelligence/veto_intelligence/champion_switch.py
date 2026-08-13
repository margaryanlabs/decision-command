from __future__ import annotations

from .connection import open_connection
from .model_eligibility import ProofState, evaluate_model_eligibility


def _num(value):
    return None if value is None else float(value)


async def _proof_state_for_model(conn, model_version: str) -> ProofState:
    row = await conn.fetchrow(
        """
        select verdict,sample_size,expectancy_bps,profit_factor,max_drawdown_bps,
               calibration_error,stable_regimes
          from public.veto_proof_edge_latest
         where model_version=$1
        """,
        model_version,
    )
    if not row:
        return ProofState(
            verdict=None,
            sample_size=0,
            expectancy_bps=None,
            profit_factor=None,
            max_drawdown_bps=None,
            calibration_error=None,
            stable_regimes=0,
        )
    return ProofState(
        verdict=row["verdict"],
        sample_size=int(row["sample_size"] or 0),
        expectancy_bps=_num(row["expectancy_bps"]),
        profit_factor=_num(row["profit_factor"]),
        max_drawdown_bps=_num(row["max_drawdown_bps"]),
        calibration_error=_num(row["calibration_error"]),
        stable_regimes=int(row["stable_regimes"] or 0),
    )


async def _require_eligible(conn, model_version: str) -> None:
    decision = evaluate_model_eligibility(await _proof_state_for_model(conn, model_version))
    if decision.status != "ELIGIBLE":
        reasons = ",".join(decision.reasons) or "PROOF_ELIGIBILITY_NOT_CLEARED"
        raise RuntimeError(f"Champion promotion blocked for {model_version}: {decision.status} [{reasons}]")


async def _challenger_for_comparison(conn, comparison_session_id: str) -> str:
    value = await conn.fetchval(
        "select challenger_version from veto.comparison_sessions where id=$1::uuid",
        comparison_session_id,
    )
    if not value:
        raise RuntimeError("Champion promotion blocked: comparison session or challenger is unavailable.")
    return str(value)


async def _proposed_model_for_case(conn, case_id: str) -> str:
    value = await conn.fetchval(
        "select proposed_champion_version from public.veto_champion_switch_latest where id=$1::uuid",
        case_id,
    )
    if not value:
        raise RuntimeError("Champion promotion blocked: switch case or proposed champion is unavailable.")
    return str(value)


async def open_switch_case(dsn:str,comparison_session_id:str,actor:str,canary_hours:int=24)->str:
    if not actor.strip():
        raise ValueError("Actor required.")
    if canary_hours<6 or canary_hours>168:
        raise ValueError("Canary duration must be 6..168 hours.")
    conn=await open_connection(dsn)
    try:
        challenger = await _challenger_for_comparison(conn, comparison_session_id)
        await _require_eligible(conn, challenger)
        value=await conn.fetchval("select veto.open_champion_switch_case($1::uuid,$2,$3)",comparison_session_id,actor.strip(),canary_hours)
        return str(value)
    finally:
        await conn.close()


async def start_canary(dsn:str,case_id:str,actor:str)->None:
    if not actor.strip():
        raise ValueError("Actor required.")
    conn=await open_connection(dsn)
    try:
        proposed = await _proposed_model_for_case(conn, case_id)
        await _require_eligible(conn, proposed)
        await conn.execute("select veto.start_champion_canary($1::uuid,$2)",case_id,actor.strip())
    finally:
        await conn.close()


async def decide_switch(dsn:str,case_id:str,actor:str,action:str,note:str|None=None)->None:
    action=action.upper().strip()
    if not actor.strip():
        raise ValueError("Actor required.")
    if action not in {"READY","REJECT"}:
        raise ValueError("Action must be READY or REJECT.")
    conn=await open_connection(dsn)
    try:
        if action == "READY":
            proposed = await _proposed_model_for_case(conn, case_id)
            await _require_eligible(conn, proposed)
        await conn.execute("select veto.decide_champion_switch($1::uuid,$2,$3,$4)",case_id,actor.strip(),action,note)
    finally:
        await conn.close()
