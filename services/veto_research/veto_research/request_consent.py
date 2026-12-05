"""UHI-009I.26: unmounted, default-off consent boundary.

The caller must render the exact server offer and obtain an affirmative user
action. No browser-supplied actor, endpoint revision or cap is trusted.
Uses existing proposed SQL; no provider request, route or migration here.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hmac
import re
from uuid import UUID

from .commercial_api_gateway import _session, reply, MAX_REQUEST_BYTES
from .openrouter_execution import Dispatch, body_for, digest
from .unified_dialogue import GENERAL
from .unified_intelligence_policy import DataScope, Mode

HASH = re.compile(r"[0-9a-f]{64}")


@dataclass(frozen=True)
class ConsentOffer:
    dispatch: Dispatch
    endpoint_revision: str
    provider_name: str


def offer_terms(*, offer, identity, request, text, now):
    if not isinstance(offer, ConsentOffer) or not isinstance(offer.dispatch, Dispatch):
        raise ValueError("INVALID_OFFER")
    d = offer.dispatch
    if (d.actor != identity.actor or d.request_id != request
            or d.scope is not DataScope.PUBLIC or d.mode is not Mode.PULSE
            or d.purpose != "general" or type(text) is not str
            or not GENERAL.fullmatch(text.strip())
            or type(offer.endpoint_revision) is not str
            or not HASH.fullmatch(offer.endpoint_revision)
            or type(offer.provider_name) is not str
            or not 1 <= len(offer.provider_name.strip()) <= 180
            or type(now) is not int or type(d.expires_ms) is not int
            or not 0 < now < d.expires_ms <= min(now + 300000, identity.valid_until_ms)
            or digest(body_for(d, text)) != d.export_sha256):
        raise ValueError("INVALID_OFFER")
    return {"version": "uhi-consent-v1", "actor": str(identity.actor),
            "session": str(identity.session), "request_id": str(request),
            "body_sha256": d.export_sha256, "scope": "public",
            "model_id": d.model_id, "provider_slug": d.provider_slug,
            "provider_name": offer.provider_name, "endpoint_revision": offer.endpoint_revision,
            "cap_microusd": d.cap_microusd, "reserved_credits": d.reserved_credits,
            "expires_ms": d.expires_ms}


async def bounded_body(chunks):
    """Host must additionally enforce transport timeout and content-length."""
    raw = bytearray()
    count = 0
    async for chunk in chunks:
        count += 1
        if (count > MAX_REQUEST_BYTES + 1 or type(chunk) is not bytes
                or len(chunk) > MAX_REQUEST_BYTES - len(raw)):
            raise ValueError("INVALID_REQUEST")
        raw.extend(chunk)
    if not raw:
        raise ValueError("INVALID_REQUEST")
    return bytes(raw)


def consent_action(*, env, action, request, body_sha256, confirmation,
                   text, verify_session, read_offer, connect, clock_ms, capture_allowed=None):
    """Trusted HTTP adapter must enforce origin/CSRF and strict JSON shape.

    For capture, confirmation is the digest of the displayed offer terms,
    submitted only on an explicit user action. Revocation uses the exact
    body digest and permits an expired offer. Neither action dispatches AI.
    A lost DB acknowledgement is uncertain, never automatically retried.
    """
    def enabled():
        if env.get("VETO_UHI_CONSENT_API_ENABLED") != "true":
            return False
        if action != "capture" or capture_allowed is None:
            return True
        try:
            return capture_allowed() is True
        except Exception:
            return False

    if not enabled():
        return reply(404, "UNAVAILABLE")
    if (action not in ("capture", "revoke") or not isinstance(request, UUID)
            or not request.int or type(body_sha256) is not str
            or not HASH.fullmatch(body_sha256)):
        return reply(400, "INVALID_REQUEST")
    if action == "capture" and (type(confirmation) is not str
                                or not HASH.fullmatch(confirmation)):
        return reply(400, "INVALID_REQUEST")
    if action == "revoke" and (confirmation is not None or text is not None):
        return reply(400, "INVALID_REQUEST")
    try:
        original = _session(verify_session, clock_ms)
    except Exception:
        return reply(503, "AUTH_UNAVAILABLE")
    if original is None:
        return reply(401, "AUTH_REQUIRED")

    def owns():
        current = _session(verify_session, clock_ms)
        return current is not None and (current.actor, current.session) == (
            original.actor, original.session)

    try:
        if action == "capture":
            offer = read_offer(original.actor, request)
            terms = offer_terms(offer=offer, identity=original, request=request,
                                text=text, now=clock_ms())
            if (not hmac.compare_digest(body_sha256, terms["body_sha256"])
                    or not hmac.compare_digest(confirmation, digest(terms))):
                return reply(403, "CONSENT_MISMATCH")
            expiry = datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(
                milliseconds=terms["expires_ms"])
            sql = "select uhi_private.capture_request_consent(%s,%s,%s,%s,%s,%s)"
            args = (original.actor, request, body_sha256, terms["endpoint_revision"],
                    terms["cap_microusd"], expiry)
        else:
            sql = "select uhi_private.revoke_request_consent(%s,%s,%s)"
            args = (original.actor, request, body_sha256)
        if not owns():
            return reply(401, "SESSION_REVOKED")
        if not enabled():
            return reply(404, "UNAVAILABLE")
    except Exception:
        return reply(403, "REQUEST_DENIED")

    try:
        with connect() as conn:
            if conn.autocommit is not False:
                return reply(503, "UNAVAILABLE")
            if not owns():
                return reply(401, "SESSION_REVOKED")
            if not enabled():
                return reply(404, "UNAVAILABLE")
            if action == "capture" and clock_ms() >= terms["expires_ms"]:
                return reply(403, "REQUEST_DENIED")
            row = conn.execute(sql, args).fetchone()
            if type(row) is not tuple or len(row) != 1 or type(row[0]) is not bool:
                raise RuntimeError("INVALID_DB_REPLY")
            # A capture must not commit after an observed policy/session loss.
            # Raise inside the transaction so its context manager rolls back.
            # This narrows the race; it is not an atomic external revocation.
            if action == "capture" and row[0] and (not owns() or not enabled()
                    or clock_ms() >= terms["expires_ms"]):
                raise RuntimeError("CAPTURE_ABORTED")
        if not owns():
            return reply(401, "SESSION_REVOKED")
        if not row[0]:
            return reply(403, "REQUEST_DENIED")
        if action == "capture" and not enabled():
            return reply(409, "RECONCILIATION_REQUIRED")
        return reply(200, "CONSENT_CAPTURED" if action == "capture" else "CONSENT_REVOKED")
    except Exception:
        return reply(409, "RECONCILIATION_REQUIRED")
