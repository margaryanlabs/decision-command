"""Server-owned composition of UHI ingress and existing gateways.

Not mounted by this module. The host must supply real trusted loaders, run
synchronous gateway I/O in its bounded worker pool and handle disconnects.
No client-provided entitlement, quote, model or database authority.
"""
from dataclasses import dataclass
from typing import Callable

from .commercial_http_host import IngressError, read_ingress

TURN = '/v1/uhi/commercial/turn'
CONSENT = {'/v1/uhi/commercial/consent/en': 'en', '/v1/uhi/commercial/consent/ru': 'ru'}


@dataclass(frozen=True, repr=False)
class HostBindings:
    auth_client: object
    model_client: object
    connect: Callable
    read_session_status: Callable
    assess_native: Callable
    read_quote: Callable
    read_offer: Callable
    clock_ms: Callable


def enabled(env, path):
    if env.get('VETO_UHI_HTTP_HOST_ENABLED') != 'true':
        return False
    flags = ('VETO_UHI_CHARTS_SESSION_ENABLED',)
    if path == TURN:
        flags += ('VETO_UHI_COMMERCIAL_API_ENABLED', 'VETO_UHI_TRUSTED_PLANNER_ENABLED')
    elif path in CONSENT:
        flags += ('VETO_UHI_CONSENT_API_ENABLED',)
    else:
        return False
    return all(env.get(flag) == 'true' for flag in flags)


async def admit(scope, receive, *, env, allowed_origin):
    """Call before buffering or invoking any trusted loader."""
    path = scope.get('path')
    if not isinstance(path, str) or not enabled(env, path):
        raise IngressError(404)
    ingress = await read_ingress(scope, receive, expected_path=path,
                                 allowed_origin=allowed_origin)
    return path, ingress


def dispatch(*, env, path, ingress, bindings, allowed_origin, cancelled):
    """Run once in the host's bounded worker; never retry ambiguous writes."""
    from .commercial_api_gateway import GatewayReply, reply
    from .commercial_http_host import Ingress
    from .trusted_request_planner import charts_commercial_api
    from .consent_gateway import consent_gateway

    if not isinstance(path, str) or not enabled(env, path):
        return reply(404, 'UNAVAILABLE')
    if (not isinstance(ingress, Ingress) or ingress.origin != allowed_origin
            or not isinstance(bindings, HostBindings) or not callable(cancelled)
            or bindings.auth_client is None or bindings.model_client is None
            or bindings.auth_client is bindings.model_client
            or not all(callable(getattr(bindings, name)) for name in (
                'connect', 'read_session_status', 'assess_native', 'read_quote',
                'read_offer', 'clock_ms'))):
        return reply(503, 'UNAVAILABLE')
    try:
        if cancelled():
            return reply(409, 'REQUEST_CANCELLED')
        common = dict(env=env, raw=ingress.raw, content_type=ingress.content_type,
            authorization=ingress.authorization, auth_client=bindings.auth_client,
            connect=bindings.connect, read_session_status=bindings.read_session_status,
            assess_native=bindings.assess_native, clock_ms=bindings.clock_ms)
        if path == TURN:
            result = charts_commercial_api(**common, model_client=bindings.model_client,
                read_quote=bindings.read_quote,
                cancelled=lambda: not enabled(env, path) or cancelled())
        else:
            result = consent_gateway(**common, method='POST', origin=ingress.origin,
                allowed_origin=allowed_origin, read_offer=bindings.read_offer,
                locale=CONSENT[path], content_length=ingress.content_length,
                content_encoding=ingress.content_encoding,
                cancelled=lambda: not enabled(env, path) or cancelled())
        if cancelled() or not enabled(env, path) or not isinstance(result, GatewayReply):
            return reply(409, 'RECONCILIATION_REQUIRED')
        return result
    except Exception:
        return reply(409, 'RECONCILIATION_REQUIRED')
