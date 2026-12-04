"""Deterministic research challenge, not portfolio risk or execution admission."""
from math import isfinite
import re

VERSION = "research-challenge-v1"
MISSING = ("ORDER_BOOK", "OPEN_INTEREST", "FUNDING", "EXECUTION_COSTS", "RISK_MANDATE", "VALIDATED_EDGE")


def finite_number(value):
    if type(value) not in (int, float):
        return False
    try:
        return isfinite(value)
    except OverflowError:
        return False


def evaluate(brief):
    required = {"facts": ("close", "range_low_24h", "range_high_24h", "last_complete_4h_return_pct", "return_24h_pct"),
                "hypothesis": ("direction", "status", "confirmation", "invalidation"),
                "evidence": ("id",)}
    if (not isinstance(brief, dict) or not {"decision", "timeframe_alignment"} <= brief.keys()
            or any(not isinstance(brief.get(name), dict) or not set(keys) <= brief[name].keys()
                   for name, keys in required.items())):
        raise ValueError("invalid challenge envelope")
    facts, hypothesis, evidence = (brief[k] for k in ("facts", "hypothesis", "evidence"))
    identity = evidence["id"]
    if not isinstance(identity, str) or not re.fullmatch(r"[a-f0-9]{64}", identity):
        raise ValueError("invalid evidence identity")
    close, low, high, move4, move24 = (facts[k] for k in (
        "close", "range_low_24h", "range_high_24h", "last_complete_4h_return_pct", "return_24h_pct"))
    if any(not finite_number(v) for v in (close, low, high, move4, move24)) or not 0 < low <= close <= high:
        raise ValueError("invalid challenge facts")
    if move4 <= -100 or move24 <= -100:
        raise ValueError("invalid positive-price return")
    direction = lambda x: "UP" if x > 0 else "DOWN" if x < 0 else "FLAT"
    primary = direction(move24)
    alignment = "ALIGNED" if direction(move4) == primary else "CONFLICT"
    if hypothesis["direction"] != primary or hypothesis["status"] != "UNPROVEN" or brief["timeframe_alignment"] != alignment or brief["decision"] != "WAIT":
        raise ValueError("inconsistent hypothesis")
    def condition(op, level):
        return {"metric": "closed_price", "operator": op, "threshold": level}
    up, down = condition(">", high), condition("<", low)
    if primary == "UP":
        expected = (up, down)
    elif primary == "DOWN":
        expected = (down, up)
    else:
        expected = (None, None)
    actual = (hypothesis["confirmation"], hypothesis["invalidation"])
    if any(c is not None and (not isinstance(c, dict) or type(c.get("threshold")) not in (int, float)) for c in actual):
        raise ValueError("invalid primary threshold type")
    if actual != expected:
        raise ValueError("inconsistent primary thresholds")
    alternatives = [{"direction": d, "condition": c, "status": "UNPROVEN"}
                    for d, c in (("UP", up), ("DOWN", down)) if d != primary]
    reasons = ["NO_VALIDATED_EDGE"]
    if alignment == "CONFLICT":
        reasons.append("TIMEFRAME_CONFLICT")
    if primary == "FLAT":
        reasons.append("NO_DIRECTION")
    if high == low:
        reasons.append("ZERO_OBSERVED_RANGE")
    return {"version": VERSION, "evidence_id": identity, "primary_direction": primary,
            "alignment": alignment, "alternatives": alternatives,
            "range_condition": {"low": low, "high": high, "inclusive": True},
            "reason_codes": reasons, "missing_risk_inputs": list(MISSING),
            "decision": "WAIT", "risk_firewall_status": "NOT_EVALUATED",
            "probability": None, "expected_value": None, "grants_execution_authority": False}
