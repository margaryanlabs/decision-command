"""Persistent native path, using the existing actor-scoped dialogue store."""
from .unified_dialogue import Intent, Target, TurnPlan, clean_question, is_followup, plan_turn
from .unified_intelligence_policy import Coverage


def persistent_plan(question, intent, symbol, *, pilot_symbols):
    current = clean_question(question)
    if not isinstance(intent, Intent):
        raise ValueError("INVALID_TURN")
    if intent is not Intent.GENERAL and is_followup(current):
        # Require exact scope; the latest prior turn is verified under the store lock.
        if symbol is None:
            return TurnPlan(Target.CONTEXT_REQUIRED, Coverage.GAP)
        if not isinstance(symbol, str) or symbol not in pilot_symbols:
            return TurnPlan(Target.SCOPE_CONFLICT, Coverage.GAP)
        return TurnPlan(Target.NATIVE_PILOT, Coverage.PARTIAL, symbol, True)
    return plan_turn(current, intent, symbol, pilot_symbols=pilot_symbols)


def persistent_turn(question, intent, symbol, *, pilot_symbols, run_native, validate_native):
    turn = persistent_plan(question, intent, symbol, pilot_symbols=pilot_symbols)
    response = {"version": "unified-turn-v1", "target": turn.target.value,
                "symbol": turn.symbol, "answer": None, "state": "BLOCKED",
                "reason": turn.target.value.upper(), "coverage": turn.coverage.value,
                "context_used": False, "external_calls": 0,
                "grants_execution_authority": False, "history_saved": False}
    if turn.target is not Target.NATIVE_PILOT:
        return response
    current = clean_question(question)
    if len(current) < 3:
        raise ValueError("INVALID_NATIVE_QUESTION")
    # run_native returns only after durable commit or exact replay.
    reply = validate_native(run_native(turn.symbol, current, turn.use_previous))
    evidence = reply.get("evidence", [])
    coverage = Coverage.UNAVAILABLE if evidence and all(
        isinstance(item, dict) and isinstance(item.get("payload"), dict)
        and item["payload"].get("state") == "UNAVAILABLE" for item in evidence
    ) else Coverage.PARTIAL
    return {**response, "state": "NATIVE_RESPONSE", "reason": None, "answer": reply,
            "coverage": coverage.value, "context_used": turn.use_previous, "history_saved": True}


def strict_prior(rows, *, symbol, locale, validate_native):
    """Call under actor lock; never skip a failed, pending or different-scope turn."""
    if not rows:
        raise ValueError("NO_MATCHING_CONTEXT")
    row = rows[-1]
    if row["state"] != "complete" or row["symbol"] != symbol or row["locale"] != locale:
        raise ValueError("NO_MATCHING_CONTEXT")
    validate_native(row["reply"])
    return clean_question(row["question"])
