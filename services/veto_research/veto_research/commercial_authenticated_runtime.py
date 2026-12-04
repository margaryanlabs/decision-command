"""Internal commercial runtime composition, disabled by default.

The only entitlement source is the dedicated DB reader. Consent and endpoint
attestation readers must be independently trusted server services, not request
JSON. No route, session implementation or provider configuration is installed.
"""
from uuid import UUID
from .authenticated_hybrid_runtime import authenticated_run
from .runtime_entitlement_reader import read_current_entitlement
from .commercial_economy import load_economy
from .trusted_authorization import Consent, Endpoint, Entitlement
from .openrouter_execution import Dispatch, Result
from .unified_intelligence_policy import DataScope


def commercial_authenticated_run(*, env, client, connect, dispatch, text, depth,
                                 coverage, streaming, clock_ms, verify_actor,
                                 read_consent, read_endpoint, cancelled, emit,
                                 storage=None, verify_storage=None):
    """Internal legacy callback seam, not the persisted entry point."""
    def admission(actor, request):
        consent = read_consent(actor, request, dispatch.export_sha256)
        if (not isinstance(consent, Consent) or consent.actor != actor
                or consent.request_id != request or consent.body_sha256 != dispatch.export_sha256
                or consent.explicit is not True or consent.scope is not DataScope.PUBLIC):
            return None
        return consent, read_endpoint(dispatch)

    if not callable(read_consent) or not callable(read_endpoint):
        return Result("EXPORT_NOT_APPROVED")
    return _commercial_run(env=env, client=client, connect=connect, dispatch=dispatch,
        text=text, depth=depth, coverage=coverage, streaming=streaming, clock_ms=clock_ms,
        verify_actor=verify_actor, read_pair=admission, persisted=False, cancelled=cancelled,
        emit=emit, storage=storage, verify_storage=verify_storage)


def _commercial_run(*, env, client, connect, dispatch, text, depth, coverage, streaming,
                    clock_ms, verify_actor, read_pair, persisted, cancelled, emit,
                    storage=None, verify_storage=None):
    def enabled():
        return all(env.get(flag) == "true" for flag in (
            "VETO_UHI_COMMERCIAL_RUNTIME_ENABLED", "VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED",
            "VETO_UHI_ENTITLEMENT_READER_ENABLED", "VETO_UHI_ORCHESTRATOR_ENABLED",
            "VETO_OPENROUTER_EXECUTION_ENABLED"
        )) and (streaming is not True or env.get("VETO_OPENROUTER_STREAM_ENABLED") == "true") and (
            not persisted or env.get("VETO_UHI_PERSISTED_ADMISSION_ENABLED") == "true")

    if not enabled():
        return Result("DISABLED")
    if not isinstance(dispatch, Dispatch) or not isinstance(dispatch.actor, UUID) or not isinstance(dispatch.request_id, UUID):
        return Result("EXPORT_NOT_APPROVED")
    if (type(streaming) is not bool
            or not all(callable(fn) for fn in (connect, verify_actor, clock_ms, read_pair, cancelled, emit))):
        return Result("EXPORT_NOT_APPROVED")

    def owns(actor):
        verified = verify_actor()
        return isinstance(verified, UUID) and verified == actor

    def load_projections(actor, request):
        # Called independently at initial approval and every revalidation.
        # No entitlement callback or client supplied economy is accepted.
        if not enabled() or actor != dispatch.actor or request != dispatch.request_id or not owns(actor):
            return None
        entitlement = read_current_entitlement(env=env, connect=connect, actor=actor,
                                                verify_actor=verify_actor, clock_ms=clock_ms)
        if not isinstance(entitlement, Entitlement) or entitlement.actor != actor:
            return None
        pair = read_pair(actor, request)
        if not isinstance(pair, tuple) or len(pair) != 2:
            return None
        consent, endpoint = pair
        if (not isinstance(consent, Consent) or consent.actor != actor
                or consent.request_id != request or consent.body_sha256 != dispatch.export_sha256
                or consent.explicit is not True or consent.scope is not DataScope.PUBLIC):
            return None
        if (not isinstance(endpoint, Endpoint) or endpoint.model_id != dispatch.model_id
                or endpoint.provider_slug != dispatch.provider_slug
                or endpoint.mode is not dispatch.mode or endpoint.quality_passed is not True
                or endpoint.privacy_passed is not True):
            return None
        # Never reuse an earlier economy configuration or identity snapshot.
        economy = load_economy(env)
        if not enabled() or not owns(actor):
            return None
        return dict(economy=economy, entitlement=entitlement, consent=consent, endpoint=endpoint)

    return authenticated_run(env=env, client=client, connect=connect, dispatch=dispatch,
        text=text, depth=depth, coverage=coverage, streaming=streaming, clock_ms=clock_ms,
        verify_actor=verify_actor, load_projections=load_projections, cancelled=cancelled,
        emit=emit, storage=storage, verify_storage=verify_storage)


def persisted_commercial_run(*, env, client, connect, dispatch, text, depth,
                             coverage, streaming, clock_ms, verify_actor,
                             cancelled, emit, storage=None, verify_storage=None):
    """Production-candidate entry point; independent persisted consent/endpoint.
    The legacy callback composition remains an internal test seam only.
    """
    if env.get("VETO_UHI_PERSISTED_ADMISSION_ENABLED") != "true":
        return Result("DISABLED")
    from .runtime_admission_reader import read_admission

    def admission(actor, request):
        if actor != dispatch.actor or request != dispatch.request_id:
            return None
        # One joined DB snapshot per projection, no cross-read mixing or cache.
        return read_admission(env=env, connect=connect, verify_actor=verify_actor,
                              clock_ms=clock_ms, dispatch=dispatch)

    return _commercial_run(env=env, client=client, connect=connect, dispatch=dispatch,
        text=text, depth=depth, coverage=coverage, streaming=streaming, clock_ms=clock_ms,
        verify_actor=verify_actor, read_pair=admission, persisted=True,
        cancelled=cancelled, emit=emit, storage=storage, verify_storage=verify_storage)
