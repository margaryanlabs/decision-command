"""Conservative server-side planner for initial public general dialogue.

Only exact greetings from the existing narrow intent grammar can proceed.
No model selection, private data classification or consent is inferred from
browser input. Trusted assessment and server quote are independent dependencies.
"""
from uuid import UUID
from .commercial_api_gateway import PreparedTurn, commercial_api, reply
from .charts_session_authority import verify_charts_session
from .openrouter_execution import Dispatch, body_for, digest
from .unified_dialogue import GENERAL
from .unified_intelligence_policy import Coverage, DataScope, Depth, Mode


def prepare_public_turn(*, env, actor, request, text, locale, assess_native, read_quote, clock_ms):
    if env.get('VETO_UHI_TRUSTED_PLANNER_ENABLED')!='true':
        return None
    if (not isinstance(actor,UUID) or not actor.int or not isinstance(request,UUID) or not request.int
            or type(text) is not str or not 1<=len(text)<=1600 or type(locale) is not str or locale not in ('ru','en')
            or not GENERAL.fullmatch(text.strip()) or not all(callable(x) for x in (assess_native,read_quote,clock_ms))):
        return None
    try:
        coverage=assess_native(actor,request,text,locale)
        if not isinstance(coverage,Coverage):
            return None
        if coverage is not Coverage.GAP:
            return PreparedTurn(None,Depth.AUTO,coverage)
        # Quote is an independently selected persisted server plan; not a
        # browser model, price, mode or budget. Runtime still checks consent,
        # exact endpoint, entitlement, reservation and claim.
        d=read_quote(actor,request)
        now=clock_ms()
        if (not isinstance(d,Dispatch) or d.actor!=actor or d.request_id!=request
                or d.scope is not DataScope.PUBLIC or d.purpose!='general' or d.mode is not Mode.PULSE
                or type(now) is not int or type(d.expires_ms) is not int
                or not 0<now<d.expires_ms<=now+300000
                or digest(body_for(d,text))!=d.export_sha256):
            return None
        return PreparedTurn(d,Depth.AUTO,coverage)
    except Exception:
        return None


def charts_commercial_api(*, env, raw, content_type, authorization, auth_client, model_client,
                          connect, read_session_status, assess_native, read_quote, clock_ms, cancelled):
    """Unwired composition: original bearer, dedicated Auth client and trusted plan.

    The host still owns HTTP bounds, TLS/client configuration and the actual
    authoritative session, native assessment and quote loaders.
    """
    if any(env.get(flag) != 'true' for flag in ('VETO_UHI_COMMERCIAL_API_ENABLED',
            'VETO_UHI_CHARTS_SESSION_ENABLED','VETO_UHI_TRUSTED_PLANNER_ENABLED')):
        return reply(404,'UNAVAILABLE')
    if auth_client is model_client:
        return reply(503,'UNAVAILABLE')
    def session():
        return verify_charts_session(env=env, authorization=authorization, client=auth_client,
            read_session_status=read_session_status, clock_ms=clock_ms)
    def prepare(actor, request, text, locale):
        return prepare_public_turn(env=env, actor=actor, request=request, text=text, locale=locale,
            assess_native=assess_native, read_quote=read_quote, clock_ms=clock_ms)
    return commercial_api(env=env, raw=raw, content_type=content_type, verify_session=session,
        prepare_turn=prepare, client=model_client, connect=connect, clock_ms=clock_ms, cancelled=cancelled)
