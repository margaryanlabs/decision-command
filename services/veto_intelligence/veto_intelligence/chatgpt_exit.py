from __future__ import annotations

from typing import Any

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _age_seconds, _dsn, _iso


def exit_posture_from_admission(
    *,
    original_direction: str,
    current_action: str,
    hard_vetoes: list[str],
    review_reasons: list[str],
) -> str:
    direction = original_direction.strip().upper()
    action = current_action.strip().upper()
    if direction not in {"LONG", "SHORT"}:
        raise ValueError("original_direction must be LONG or SHORT")
    if hard_vetoes or action == "VETO":
        return "EXIT_REVIEW"
    if action == "WAIT":
        return "REDUCE_OR_HOLD_REVIEW"
    if action in {f"ENTER_{direction}", direction}:
        return "HOLD_REVIEW"
    if action.startswith("ENTER_") and direction not in action:
        return "EXIT_REVIEW"
    return "REASSESS"


async def review_existing_position(
    decision_id: str,
    *,
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    decision_id = decision_id.strip()
    if not decision_id or len(decision_id) > 80:
        raise ValueError("decision_id is required")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        original = await conn.fetchrow(
            """select decision_id::text,instrument_id,direction,entry,stop,target,position_size,
                      horizon,decision,confidence,created_at,expires_at
               from veto.decision_records where decision_id::text=$1""",
            decision_id,
        )
        if original is None:
            raise VetoEvidenceUnavailable(f"VETO decision {decision_id} was not found.")

        symbol = str(original["instrument_id"]).split("-")[0].upper()
        current = await conn.fetchrow(
            """select symbol,direction,event_ts,action,candidate_action,score,confidence,
                      net_edge_bps,required_edge_bps,evidence_coverage,hard_vetoes,
                      review_reasons,factors,reevaluate_when,model_version,expires_at
               from public.veto_trade_admission_latest
               where upper(symbol)=upper($1) and direction=$2""",
            symbol,
            str(original["direction"]).lower(),
        )
    finally:
        await conn.close()

    if current is None:
        raise VetoEvidenceUnavailable(
            f"No current VETO admission evidence exists to review position {decision_id}."
        )
    age = _age_seconds(current["event_ts"])
    if age is None or age > max_age_seconds:
        age_text = "unknown" if age is None else f"{age:.1f}s"
        raise VetoEvidenceUnavailable(
            f"Current admission evidence is stale ({age_text}); freshness limit is {max_age_seconds}s."
        )

    hard_vetoes = list(current["hard_vetoes"] or [])
    review_reasons = list(current["review_reasons"] or [])
    posture = exit_posture_from_admission(
        original_direction=str(original["direction"]),
        current_action=str(current["action"]),
        hard_vetoes=hard_vetoes,
        review_reasons=review_reasons,
    )

    return {
        "status": "OBSERVED_POSITION_REVIEW",
        "decision_id": decision_id,
        "symbol": symbol,
        "original": {
            "direction": original["direction"],
            "entry": float(original["entry"]),
            "stop": float(original["stop"]),
            "target": float(original["target"]),
            "position_size": float(original["position_size"]),
            "horizon": original["horizon"],
            "decision": original["decision"],
            "confidence": float(original["confidence"]),
            "created_at": _iso(original["created_at"]),
            "expires_at": _iso(original["expires_at"]),
        },
        "current": {
            "action": current["action"],
            "candidate_action": current["candidate_action"],
            "score": float(current["score"]),
            "confidence": float(current["confidence"]),
            "net_edge_bps": None if current["net_edge_bps"] is None else float(current["net_edge_bps"]),
            "required_edge_bps": float(current["required_edge_bps"]),
            "evidence_coverage": float(current["evidence_coverage"]),
            "hard_vetoes": hard_vetoes,
            "review_reasons": review_reasons,
            "factors": current["factors"],
            "reevaluate_when": list(current["reevaluate_when"] or []),
            "model_version": current["model_version"],
            "observed_at": _iso(current["event_ts"]),
            "expires_at": _iso(current["expires_at"]),
            "age_seconds": round(age, 2),
        },
        "exit_intelligence": {
            "posture": posture,
            "meaning": {
                "HOLD_REVIEW": "Current same-direction evidence remains admissible; review holding rather than adding automatically.",
                "REDUCE_OR_HOLD_REVIEW": "Current edge is insufficient for a fresh entry; reassess exposure and invalidation before continuing to hold.",
                "EXIT_REVIEW": "Current evidence contains a hard veto or opposite-direction admission; immediate human review of exit/reduction is warranted.",
                "REASSESS": "Current state does not map cleanly to a hold/reduce/exit posture; reassess with fresh canonical pretrade evidence.",
            }[posture],
        },
        "boundary": (
            "Read-only exit intelligence. VETO compares the original persisted decision with fresh current admission evidence. "
            "It does not know whether the user actually entered, the live account size, fill price, tax state, or private portfolio unless authenticated state is connected, and it never executes an exit."
        ),
    }
