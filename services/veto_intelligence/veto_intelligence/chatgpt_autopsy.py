from __future__ import annotations

from typing import Any

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _dsn, _iso


def classify_autopsy(*, decision: str, counterfactual: str) -> str:
    """Separate decision quality from outcome quality using VETO's counterfactual label."""
    decision = decision.upper()
    counterfactual = counterfactual.upper()
    if counterfactual == "TRUE_APPROVAL":
        return "GOOD_DECISION_GOOD_OUTCOME"
    if counterfactual == "FALSE_APPROVAL":
        return "BAD_DECISION_BAD_OUTCOME"
    if counterfactual == "TRUE_VETO":
        return "GOOD_BLOCKED_DECISION"
    if counterfactual == "FALSE_VETO":
        return "MISSED_OPPORTUNITY_OR_OVERCAUTIOUS_VETO"
    return "INDETERMINATE"


async def autopsy_veto_decision(decision_id: str, horizon: str = "24h") -> dict[str, Any]:
    decision_id = decision_id.strip()
    horizon = horizon.strip().lower()
    if not decision_id or len(decision_id) > 80:
        raise ValueError("decision_id is required")
    if horizon not in {"5m", "15m", "1h", "4h", "24h"}:
        raise ValueError("unsupported horizon")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        decision = await conn.fetchrow(
            """select decision_id::text,instrument_id,direction,decision,confidence,
                      entry,stop,target,created_at,model_version,calculation_version
               from veto.decision_records where decision_id::text=$1""",
            decision_id,
        )
        if decision is None:
            raise VetoEvidenceUnavailable(f"VETO decision {decision_id} was not found.")

        outcome = await conn.fetchrow(
            """select outcome_id::text,horizon,observed_at,future_price,signed_return_bps,
                      maximum_favorable_excursion_bps,maximum_adverse_excursion_bps,
                      stop_hit,target_hit,time_to_stop_seconds,time_to_target_seconds,
                      realized_volatility_bps,risk_adjusted_r,source_price_reference,
                      calculation_version
               from veto.decision_outcomes
               where decision_id::text=$1 and horizon=$2
               order by observed_at desc limit 1""",
            decision_id,
            horizon,
        )
        if outcome is None:
            raise VetoEvidenceUnavailable(
                f"Outcome for VETO decision {decision_id} at horizon {horizon} is not available yet."
            )

        counterfactual = await conn.fetchrow(
            """select classification,methodology_version
               from veto.counterfactual_outcomes
               where decision_id::text=$1 and outcome_id::text=$2
               order by methodology_version desc limit 1""",
            decision_id,
            outcome["outcome_id"],
        )
        correction = await conn.fetchrow(
            """select failure_classification,context,correction_hypothesis,calculation_version
               from veto.decision_corrections
               where decision_id::text=$1 and outcome_id::text=$2
               order by created_at desc nulls last limit 1""",
            decision_id,
            outcome["outcome_id"],
        )
    finally:
        await conn.close()

    cf = "INDETERMINATE" if counterfactual is None else str(counterfactual["classification"])
    verdict = classify_autopsy(decision=str(decision["decision"]), counterfactual=cf)

    return {
        "status": "OBSERVED_OUTCOME",
        "decision_id": decision["decision_id"],
        "instrument_id": decision["instrument_id"],
        "original_decision": {
            "direction": decision["direction"],
            "decision": decision["decision"],
            "confidence": float(decision["confidence"]),
            "entry": float(decision["entry"]),
            "stop": float(decision["stop"]),
            "target": float(decision["target"]),
            "created_at": _iso(decision["created_at"]),
            "model_version": decision["model_version"],
            "calculation_version": decision["calculation_version"],
        },
        "outcome": {
            "horizon": outcome["horizon"],
            "observed_at": _iso(outcome["observed_at"]),
            "future_price": float(outcome["future_price"]),
            "signed_return_bps": float(outcome["signed_return_bps"]),
            "maximum_favorable_excursion_bps": float(outcome["maximum_favorable_excursion_bps"]),
            "maximum_adverse_excursion_bps": float(outcome["maximum_adverse_excursion_bps"]),
            "stop_hit": bool(outcome["stop_hit"]),
            "target_hit": bool(outcome["target_hit"]),
            "time_to_stop_seconds": outcome["time_to_stop_seconds"],
            "time_to_target_seconds": outcome["time_to_target_seconds"],
            "realized_volatility_bps": float(outcome["realized_volatility_bps"]),
            "risk_adjusted_r": None if outcome["risk_adjusted_r"] is None else float(outcome["risk_adjusted_r"]),
            "source_price_reference": outcome["source_price_reference"],
            "calculation_version": outcome["calculation_version"],
        },
        "counterfactual_class": cf,
        "autopsy_verdict": verdict,
        "failure_classification": None if correction is None else correction["failure_classification"],
        "correction_hypothesis": None if correction is None else correction["correction_hypothesis"],
        "correction_context": None if correction is None else correction["context"],
        "boundary": (
            "Outcome autopsy separates decision quality from realized outcome. A profitable outcome does not prove a good decision, "
            "and a loss does not by itself prove a bad decision. This tool reports measured VETO outcome records only."
        ),
    }
