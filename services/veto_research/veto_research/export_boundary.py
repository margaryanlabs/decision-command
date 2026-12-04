"""Validate explanation-only handoff metadata, never authorize provider execution."""
import hashlib
import json
import re


PROVIDERS = ("OPENAI", "ANTHROPIC", "GOOGLE", "LOCAL")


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
                or payload["schema"] != "public-financial-explanation-v1" or payload["decision"] != "WAIT"
                or type(payload["as_of_ms"]) is not int or not 10**12 <= payload["as_of_ms"] <= now_ms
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
