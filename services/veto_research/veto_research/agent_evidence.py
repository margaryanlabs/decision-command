"""Common observation consistency at the contextual agent output boundary."""
import math
import re

from .market import canonical

STEP = 3600000
COMMON = ("market", "challenge", "memory")
MAX_TIME = 4102444800000


def stamp(value):
    return type(value) is int and 10**12 <= value <= MAX_TIME


def check_common(name, payload, cutoff):
    if name == "macro" and payload["state"] == "OBSERVED" and "as_of_ms" in payload:
        if payload["as_of_ms"] != cutoff:
            raise ValueError("macro evidence must use the current request cutoff")
    if name not in COMMON or payload["state"] not in ("OBSERVED", "HISTORICAL_STALE"):
        return
    observed, available = payload["observed_ms"], payload["available_ms"]
    if (not all(stamp(t) for t in (observed, available, cutoff)) or observed % STEP
            or not observed <= available <= cutoff
            or payload["state"] != ("OBSERVED" if cutoff-observed < 2*STEP else "HISTORICAL_STALE")
            or any(not isinstance(payload.get(k), str) or not re.fullmatch(r"[a-f0-9]{64}", payload[k])
                   for k in ("evidence_id", "artifact_id"))):
        raise ValueError("invalid common observation chronology or identity")
    if name in ("market", "challenge") and payload.get("decision") != "WAIT":
        raise ValueError("invalid research authority")
    if name == "challenge":
        if payload.get("risk_authority") is not False:
            raise ValueError("invalid risk authority")
        reasoning = payload.get("reasoning")
        if reasoning is not None and (not isinstance(reasoning, dict)
                or payload["state"] != "OBSERVED"
                or reasoning.get("version") != "financial-reasoning-v1"
                or not isinstance(reasoning.get("scope"), dict)
                or reasoning["scope"] != payload.get("context")
                or reasoning.get("evidence_id") != payload["evidence_id"]
                or not stamp(reasoning.get("observed_ms")) or reasoning["observed_ms"] != observed
                or not stamp(reasoning.get("as_of_ms")) or reasoning["as_of_ms"] != cutoff
                or reasoning.get("decision") != "WAIT"
                or reasoning.get("grants_execution_authority") is not False):
            raise ValueError("reasoning must match the current observation and research authority")
    if name == "memory" and payload.get("quality_claim") != "NOT_ESTABLISHED":
        raise ValueError("unsupported memory quality claim")


def _directions_agree(common):
    market = next((item["payload"] for item in common if item["tool"] == "market"), {})
    challenge = next((item["payload"] for item in common if item["tool"] == "challenge"), {})
    reasoning = challenge.get("reasoning")
    # Specialized projections may omit market facts; reasoning itself is optional.
    if "facts" not in market or reasoning is None:
        return True
    try:
        for metric, direction_key in (("return_1h_pct", "direction_1h"),
                                      ("last_complete_4h_return_pct", "direction_4h"),
                                      ("return_24h_pct", "direction_24h")):
            value = market["facts"][metric]
            if type(value) not in (int, float) or not math.isfinite(value):
                return False
            expected = "UP" if value > 0 else "DOWN" if value < 0 else "FLAT"
            if reasoning["facts"][direction_key] != expected:
                return False
    except (KeyError, TypeError, ArithmeticError):
        return False
    return True


def reconcile_common(evidence):
    common = [item for item in evidence if item["tool"] in COMMON
              and item["payload"]["state"] in ("OBSERVED", "HISTORICAL_STALE")]
    identities = {tuple(item["payload"][k] for k in
                       ("evidence_id", "artifact_id", "observed_ms", "available_ms", "state"))
                  for item in common}
    calculation_evidence = set()
    for item in common:
        payload = item["payload"]
        if item["tool"] == "challenge":
            payload = payload.get("reasoning") or {}
        elif item["tool"] != "market":
            continue
        if "calculation_evidence" in payload:
            calculation_evidence.add(canonical(payload["calculation_evidence"]))
    if len(identities) > 1 or len(calculation_evidence) > 1 or not _directions_agree(common):
        # No arbitrary winner: all conflicting common sections are unavailable.
        for item in common:
            item["payload"] = {"state": "UNAVAILABLE"}
    return evidence
