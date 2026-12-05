"""Trusted DB admission reader, no consent inferred from a dispatch grant."""
from uuid import UUID
import re
from .trusted_authorization import Consent, Endpoint
from .unified_intelligence_policy import DataScope, Mode
from .openrouter_execution import Dispatch

HASH = re.compile(r"[0-9a-f]{64}")
KEYS = frozenset(("actor", "request_id", "body_sha256", "consent_until_ms",
                  "endpoint_revision", "model_id", "provider_slug", "provider_name",
                  "mode", "streaming", "prompt_price_per_million",
                  "completion_price_per_million", "max_output", "cap_microusd",
                  "endpoint_until_ms"))


def read_admission(*, env, connect, verify_actor, clock_ms, dispatch):
    if env.get("VETO_UHI_PERSISTED_ADMISSION_ENABLED") != "true":
        return None
    if (not isinstance(dispatch, Dispatch) or not isinstance(dispatch.actor, UUID)
            or not isinstance(dispatch.request_id, UUID)
            or not isinstance(dispatch.export_sha256, str) or not HASH.fullmatch(dispatch.export_sha256)
            or not all(callable(x) for x in (connect, verify_actor, clock_ms))):
        return None
    d = dispatch

    def owns():
        actor = verify_actor()
        return isinstance(actor, UUID) and actor == d.actor

    try:
        if not owns():
            return None
        with connect() as conn:
            if conn.autocommit is not False:
                return None
            row = conn.execute("select uhi_private.read_request_admission(%s,%s,%s)",
                               (d.actor, d.request_id, d.export_sha256)).fetchone()
            if not isinstance(row, tuple) or len(row) != 1:
                return None
            p = row[0]
        if not owns() or not isinstance(p, dict) or set(p) != KEYS:
            return None
        if (p["actor"] != str(d.actor) or p["request_id"] != str(d.request_id)
                or p["body_sha256"] != d.export_sha256
                or not isinstance(p["endpoint_revision"], str) or not HASH.fullmatch(p["endpoint_revision"])
                or p["model_id"] != d.model_id or p["provider_slug"] != d.provider_slug
                or not isinstance(d.mode, Mode) or p["mode"] != d.mode.value
                or not isinstance(p["provider_name"], str) or not 1 <= len(p["provider_name"].strip()) <= 180
                or type(p["streaming"]) is not bool):
            return None
        for k, lo, hi in (("prompt_price_per_million", 0, 1000000),
                          ("completion_price_per_million", 0, 1000000),
                          ("max_output", 1, 16384), ("cap_microusd", 1, 10**12)):
            if type(p[k]) is not int or not lo <= p[k] <= hi:
                return None
        if (p["prompt_price_per_million"] != d.prompt_price_per_million
                or p["completion_price_per_million"] != d.completion_price_per_million
                or p["max_output"] < d.output_cap or p["cap_microusd"] != d.cap_microusd):
            return None
        now, consent_end, endpoint_end = clock_ms(), p["consent_until_ms"], p["endpoint_until_ms"]
        if (any(type(x) is not int for x in (now, consent_end, endpoint_end))
                or not 0 < now < consent_end <= endpoint_end <= 253402300799000
                or consent_end - now > 300000):
            return None
        return (Consent(d.actor, d.request_id, d.export_sha256, DataScope.PUBLIC, True, consent_end),
                Endpoint(d.model_id, d.provider_slug, p["provider_name"], d.mode, True, True,
                         p["streaming"], p["prompt_price_per_million"], p["completion_price_per_million"],
                         p["max_output"], p["cap_microusd"], endpoint_end))
    except Exception:
        return None
