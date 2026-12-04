"""Validate explanation-only handoff metadata, never authorize provider execution."""
import hashlib
import json
import re


PROVIDERS = ("OPENAI", "ANTHROPIC", "GOOGLE", "LOCAL")


PAYLOAD_FIELDS = frozenset(("schema", "locale", "symbol", "observed_ms", "as_of_ms",
                            "evidence_id", "facts", "contradictions", "conclusion", "limitations", "decision"))
LIMITATIONS = ["VALIDATED_EDGE", "CALIBRATED_PROBABILITY", "EXECUTION_COSTS", "RISK_MANDATE", "CAUSAL_EVIDENCE"]


def valid_public_payload(payload, now_ms):
    if (not isinstance(payload, dict) or set(payload) != PAYLOAD_FIELDS
            or payload["schema"] != "public-financial-explanation-v1" or payload["decision"] != "WAIT"
            or payload["locale"] not in ("ru", "en") or payload["symbol"] not in ("BTCUSDT", "ETHUSDT", "SOLUSDT")
            or not isinstance(payload["evidence_id"], str) or not re.fullmatch(r"[a-f0-9]{64}", payload["evidence_id"])
            or type(payload["observed_ms"]) is not int or type(payload["as_of_ms"]) is not int
            or not 10**12 <= payload["observed_ms"] <= payload["as_of_ms"] <= now_ms
            or payload["observed_ms"] % 3600000 or payload["as_of_ms"] >= payload["observed_ms"] + 7200000
            or payload["limitations"] != LIMITATIONS):
        return False
    facts = payload["facts"]
    required = {"direction_1h", "direction_4h", "direction_24h"}
    if (not isinstance(facts, dict) or set(facts) not in (required, required | {"regime"})
            or any(facts[k] not in ("UP", "DOWN", "FLAT") for k in required)
            or ("regime" in facts and facts["regime"] not in ("TREND_UP", "TREND_DOWN", "RANGE_LIKE", "MIXED", "FLAT"))):
        return False
    d1, d4, d24 = (facts[k] for k in ("direction_1h", "direction_4h", "direction_24h"))
    conflicts = []
    if d4 != d24:
        conflicts.append("FOUR_HOUR_VS_DAILY")
    if d1 != d24:
        conflicts.append("HOURLY_VS_DAILY")
    if (facts.get("regime"), d24) in (("TREND_UP", "DOWN"), ("TREND_DOWN", "UP")):
        conflicts.append("REGIME_VS_DAILY")
    conclusion = "DIRECTION_CONFLICT" if conflicts else "NO_DIRECTION" if d24 == "FLAT" else "DIRECTIONAL_OBSERVATION_ONLY"
    return payload["contradictions"] == conflicts and payload["conclusion"] == conclusion


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                    separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def verify_handoff(result, now_ms, remaining_microusd):
    """Return a detached plan or None. Inputs must come from trusted server policy.

    Matching hashes do not authenticate consent or reserve money. No execution grant.
    """
    try:
        if (type(now_ms) is not int or not 10**12 <= now_ms <= 4102444800000
                or type(remaining_microusd) is not int or remaining_microusd < 0
                or result["version"] != "model-gateway-plan-v1"
                or result["state"] != "EXTERNAL_PLAN_ONLY" or result["decision"] != "WAIT"
                or result["provider_execution_authorized"] is not False
                or result["grants_execution_authority"] is not False
                or result["budget_reserved"] is not False
                or type(result["llm_calls_attempted"]) is not int or result["llm_calls_attempted"] != 0):
            return None
        native, plan = result["native"], result["external_plan"]
        payload = native["payload"]
        if (not isinstance(plan, dict) or set(plan) != {"provider", "model_id", "payload_hash", "expires_ms",
                "max_cost_microusd", "max_output_tokens", "max_calls", "automatic_fallback", "purpose"}
                or plan["provider"] not in PROVIDERS or not isinstance(plan["model_id"], str)
                or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}", plan["model_id"])
                or not valid_public_payload(payload, now_ms)
                or type(plan["expires_ms"]) is not int
                or not now_ms < plan["expires_ms"] <= min(payload["as_of_ms"] + 300000, 4102444800000)
                or type(plan["max_cost_microusd"]) is not int
                or not 0 < plan["max_cost_microusd"] <= min(100000, remaining_microusd)
                or type(plan["max_output_tokens"]) is not int or not 1 <= plan["max_output_tokens"] <= 512
                or type(plan["max_calls"]) is not int or plan["max_calls"] != 1
                or plan["automatic_fallback"] is not False or plan["purpose"] != "EXPLANATION_ONLY"
                or native["payload_hash"] != digest(payload) or plan["payload_hash"] != native["payload_hash"]
                or result["plan_hash"] != digest(plan)):
            return None
        return dict(plan)
    except (TypeError, ValueError, KeyError, AttributeError, ArithmeticError, RecursionError):
        return None
