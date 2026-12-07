"""Default-off, unmounted consent API composition. No inference or debit."""
from .commercial_api_gateway import _session, reply
from .consent_http_contract import parse_consent_request
from .request_consent import consent_action, offer_terms, ConsentOffer
from .openrouter_execution import digest
from .trusted_request_planner import prepare_public_turn
from .unified_intelligence_policy import Coverage
from .charts_session_authority import verify_charts_session


def consent_gateway(*, env, raw, method, content_type, origin, allowed_origin,
                    authorization, auth_client, read_session_status, read_offer,
                    assess_native, connect, clock_ms, locale, content_length=None,
                    content_encoding=None, cancelled=None):
    """Host supplies trusted per-surface origin, locale and loaders.

    Host must bound the stream and reject ambiguous headers before calling.
    Offer loader returns the same persisted quote/revision for both actions;
    actual trusted loaders and mounted route remain separate integration gates.
    """
    if any(env.get(k) != 'true' for k in ('VETO_UHI_CONSENT_API_ENABLED',
                                        'VETO_UHI_CHARTS_SESSION_ENABLED')):
        return reply(404, 'UNAVAILABLE')
    try:
        parsed = parse_consent_request(raw=raw, method=method, content_type=content_type,
            origin=origin, allowed_origin=allowed_origin, authorization=authorization,
            content_length=content_length, content_encoding=content_encoding)
    except ValueError:
        return reply(400, 'INVALID_REQUEST')
    action = parsed['action']

    def request_active():
        # A disconnected client must not grant new consent. Revocation is a
        # protective operation: once admitted, it may finish even on disconnect.
        if action == 'revoke' or cancelled is None:
            return True
        try:
            return callable(cancelled) and cancelled() is False
        except Exception:
            return False

    if not request_active():
        return reply(409, 'REQUEST_CANCELLED')
    if action != 'revoke' and env.get('VETO_UHI_TRUSTED_PLANNER_ENABLED') != 'true':
        return reply(404, 'UNAVAILABLE')

    def session():
        return verify_charts_session(env=env, authorization=authorization, client=auth_client,
            read_session_status=read_session_status, clock_ms=clock_ms)

    try:
        original = _session(session, clock_ms)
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
            current = _session(session, clock_ms)
            denied = current is None or (current.actor, current.session) != (
                original.actor, original.session)
        except Exception:
            denied = True
        return None if denied else current

    def approved_offer(actor, request):
        if not request_active():
            return None
        # Native First: loader is invoked only if native coverage has a GAP.
        selected = []

        def quote(a, r):
            offer = read_offer(a, r)
            if not isinstance(offer, ConsentOffer):
                return None
            selected.append(offer)
            return offer.dispatch

        turn = prepare_public_turn(env=env, actor=actor, request=request,
            text=parsed['text'], locale=locale, assess_native=assess_native,
            read_quote=quote, clock_ms=clock_ms)
        if (turn is None or turn.coverage is not Coverage.GAP or len(selected) != 1
                or turn.dispatch != selected[0].dispatch or owner() is None):
            return None
        return selected[0]

    def capture_allowed():
        return request_active() and all(env.get(k) == 'true' for k in ('VETO_UHI_CONSENT_API_ENABLED',
            'VETO_UHI_CHARTS_SESSION_ENABLED', 'VETO_UHI_TRUSTED_PLANNER_ENABLED'))

    if action != 'preview':
        return consent_action(env=env, **parsed, verify_session=owner,
                              read_offer=approved_offer, connect=connect, clock_ms=clock_ms,
                              capture_allowed=capture_allowed)
    try:
        offer = approved_offer(original.actor, parsed['request'])
        current = owner()
        if current is None:
            return reply(401, 'SESSION_REVOKED')
        if env.get('VETO_UHI_CONSENT_API_ENABLED') != 'true' or env.get(
                'VETO_UHI_TRUSTED_PLANNER_ENABLED') != 'true':
            return reply(404, 'UNAVAILABLE')
        terms = offer_terms(offer=offer, identity=current, request=parsed['request'],
                            text=parsed['text'], now=clock_ms())
        # Do not disclose actor/session IDs or raw prompt in the response.
        public_terms = {k: v for k, v in terms.items() if k not in ('actor', 'session')}
        if not capture_allowed():
            return reply(404, 'UNAVAILABLE')
        if owner() is None:
            return reply(401, 'SESSION_REVOKED')
        if clock_ms() >= terms['expires_ms']:
            return reply(403, 'REQUEST_DENIED')
        if not capture_allowed():
            return reply(409, 'REQUEST_CANCELLED')
        return reply(200, 'CONSENT_OFFER', offer=public_terms, confirmation=digest(terms))
    except Exception:
        return reply(403, 'REQUEST_DENIED')
