"""Unmounted, non-streaming consumer API boundary. Disabled by default.

The HTTP host must bound body bytes before buffering, verify the original
bearer against the Charts auth/session authority, and supply a dedicated
consumer database connection and server-owned turn planner. The Genesis
operator token and client-supplied actor/dispatch must never be used here.
"""
from dataclasses import dataclass
import json
from uuid import UUID

from .commercial_authenticated_runtime import persisted_commercial_run
from .openrouter_execution import Dispatch, Result, body_for, digest
from .unified_intelligence_policy import Coverage, Depth

MAX_REQUEST_BYTES = 8192


@dataclass(frozen=True)
class SessionIdentity:
    actor: UUID
    session: UUID
    valid_until_ms: int


@dataclass(frozen=True)
class PreparedTurn:
    dispatch: Dispatch | None
    depth: Depth
    coverage: Coverage


@dataclass(frozen=True)
class GatewayReply:
    status: int
    body: dict

    def headers(self):
        return {'Cache-Control': 'private, no-store', 'Vary': 'Authorization',
                'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff'}


def reply(status, code, **fields):
    return GatewayReply(status, {'version': 'uhi-commercial-api-v1', 'code': code, **fields})


def _unique(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError('DUPLICATE_KEY')
        out[key] = value
    return out


def _parse(raw):
    if type(raw) is not bytes or not 0 < len(raw) <= MAX_REQUEST_BYTES:
        raise ValueError('INVALID_REQUEST')
    value = json.loads(raw.decode('utf-8', errors='strict'), object_pairs_hook=_unique)
    if type(value) is not dict or set(value) != {'request_id', 'text', 'locale'}:
        raise ValueError('INVALID_REQUEST')
    request, text, locale = value['request_id'], value['text'], value['locale']
    if type(request) is not str or type(text) is not str or type(locale) is not str:
        raise ValueError('INVALID_REQUEST')
    identifier = UUID(request)
    if identifier.int == 0 or str(identifier) != request or locale not in ('ru', 'en'):
        raise ValueError('INVALID_REQUEST')
    if not text.strip() or len(text) > 1600 or '\x00' in text:
        raise ValueError('INVALID_REQUEST')
    text.encode('utf-8', errors='strict')
    return identifier, text, locale


def _session(verify_session, clock_ms):
    identity, now = verify_session(), clock_ms()
    if (not isinstance(identity, SessionIdentity) or not isinstance(identity.actor, UUID)
            or not isinstance(identity.session, UUID) or not identity.actor.int or not identity.session.int
            or type(now) is not int or type(identity.valid_until_ms) is not int
            or not 0 < now < identity.valid_until_ms <= 253402300799000):
        return None
    return identity


def commercial_api(*, env, raw, content_type, verify_session, prepare_turn,
                   client, connect, clock_ms, cancelled):
    """No public route; host dependencies must be trusted server functions.

    verify_session is bound to the same original bearer on every invocation.
    prepare_turn must independently determine native coverage and data rights
    and return the server-owned dispatch; it cannot simply echo client claims.
    Storage and SSE are intentionally not exposed through this first boundary.
    """
    if env.get('VETO_UHI_COMMERCIAL_API_ENABLED') != 'true':
        return reply(404, 'UNAVAILABLE')
    if type(content_type) is not str or content_type.strip().lower() != 'application/json':
        return reply(415, 'INVALID_REQUEST')
    try:
        request, text, locale = _parse(raw)
    except (ValueError, TypeError, UnicodeError, RecursionError):
        return reply(400, 'INVALID_REQUEST')
    try:
        original = _session(verify_session, clock_ms)
    except Exception:
        return reply(503, 'AUTH_UNAVAILABLE')
    if original is None:
        return reply(401, 'AUTH_REQUIRED')
    denied = False

    def owner():
        nonlocal denied
        if denied:
            return None
        try:
            current = _session(verify_session, clock_ms)
            denied = current is None or (current.actor, current.session) != (original.actor, original.session)
        except Exception:
            denied = True
        return None if denied else original.actor

    def enabled():
        return env.get('VETO_UHI_COMMERCIAL_API_ENABLED') == 'true'

    try:
        candidate = prepare_turn(original.actor, request, text, locale)
        if owner() is None:
            return reply(401, 'SESSION_REVOKED')
        if not enabled():
            return reply(404, 'UNAVAILABLE')
        if (not isinstance(candidate, PreparedTurn) or not isinstance(candidate.coverage, Coverage)
                or not isinstance(candidate.depth, Depth)):
            return reply(403, 'REQUEST_DENIED')
        if candidate.coverage is not Coverage.GAP:
            return reply(409, 'NATIVE_REQUIRED' if candidate.coverage is not Coverage.UNAVAILABLE else 'DATA_UNAVAILABLE')
        d = candidate.dispatch
        if (not isinstance(d, Dispatch) or d.actor != original.actor or d.request_id != request
                or digest(body_for(d, text)) != d.export_sha256):
            return reply(403, 'REQUEST_DENIED')
    except Exception:
        return reply(403, 'REQUEST_DENIED')

    try:
        result = persisted_commercial_run(env=env, client=client, connect=connect, dispatch=d,
            text=text, depth=candidate.depth, coverage=candidate.coverage, streaming=False,
            clock_ms=clock_ms, verify_actor=owner, cancelled=lambda: not enabled() or cancelled(),
            emit=lambda event: None)
    except Exception:
        # The execution boundary may already have reserved or claimed. No retry.
        result = Result('RECONCILIATION_REQUIRED')
    if owner() is None:
        return reply(401, 'SESSION_REVOKED')
    if not enabled():
        # Execution may already have committed; require reconciliation rather
        # than present a retryable-looking availability error.
        return reply(409, 'RECONCILIATION_REQUIRED')
    if not isinstance(result, Result):
        return reply(409, 'RECONCILIATION_REQUIRED')
    if result.state == 'GENERAL_RESPONSE':
        answer = result.answer
        if type(answer) is str and answer.strip() and len(answer) <= 100000:
            try:
                answer.encode('utf-8', errors='strict')
                return reply(200, 'GENERAL_RESPONSE', answer=answer)
            except UnicodeError:
                pass
        return reply(409, 'RESPONSE_UNAVAILABLE')
    # Never expose raw errors, generation identifiers or provider receipts.
    if result.state in ('RECONCILIATION_REQUIRED', 'DISPATCH_REPLAY_BLOCKED', 'INCOMPLETE_RESPONSE'):
        return reply(409, result.state)
    if result.state == 'SESSION_REVOKED':
        return reply(401, 'SESSION_REVOKED')
    if result.state in ('DISABLED', 'NOT_CONFIGURED'):
        return reply(503, 'UNAVAILABLE')
    if result.state in ('EXPORT_NOT_APPROVED', 'DISPATCH_DENIED', 'STORAGE_NOT_APPROVED'):
        return reply(403, 'REQUEST_DENIED')
    return reply(409, 'RESPONSE_UNAVAILABLE')
