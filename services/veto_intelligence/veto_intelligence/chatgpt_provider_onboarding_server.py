from __future__ import annotations

import asyncio
import hashlib
import html
import os
from urllib.parse import parse_qs

import asyncpg
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, PlainTextResponse, Response
from starlette.routing import Route

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_production_config import validate_onboarding_config
from .chatgpt_provider_connection_lifecycle import ProviderConnectionLifecycle
from .chatgpt_provider_credential_store import FileCredentialStore
from .chatgpt_provider_credentials import FileCredentialResolver
from .chatgpt_provider_onboarding import onboard_provider_connection
from .chatgpt_provider_onboarding_web import credential_form_html, validate_credential_submission, verify_onboarding_handoff
from .chatgpt_provider_sync_scheduler import run_provider_sync_forever
from .db import create_pool

SECURITY_HEADERS = {
    "cache-control": "no-store, max-age=0",
    "pragma": "no-cache",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
}


def _sync_colocated() -> bool:
    return os.getenv("VETO_PROVIDER_SYNC_IN_ONBOARDING", "true").strip().lower() in {"1", "true", "yes", "on"}


def _html(body: str, status_code: int = 200) -> HTMLResponse:
    return HTMLResponse(body, status_code=status_code, headers=SECURITY_HEADERS)


def _message(title: str, text: str) -> str:
    safe_title = html.escape(title)
    safe_text = html.escape(text)
    return f"<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>{safe_title} · VETO</title></head><body style='font-family:system-ui;background:#090b0e;color:#f4f7fb'><main style='max-width:520px;margin:10vh auto;padding:28px'><h1>{safe_title}</h1><p>{safe_text}</p></main></body></html>"


async def _consume_session(pool: asyncpg.Pool, verified) -> None:
    session_hash = hashlib.sha256(verified.session_id.encode()).hexdigest()
    async with pool.acquire() as conn:
        status = await conn.execute(
            """insert into private.veto_provider_onboarding_sessions(session_hash,tenant_id,owner_subject,provider,outcome)
               values($1,$2,$3,$4,'PENDING') on conflict do nothing""",
            session_hash, verified.tenant_id, verified.subject, verified.provider,
        )
    if status.endswith(" 0"):
        raise ValueError("onboarding session has already been consumed")


async def _mark_outcome(pool: asyncpg.Pool, verified, *, connection_id: str | None, outcome: str) -> None:
    session_hash = hashlib.sha256(verified.session_id.encode()).hexdigest()
    async with pool.acquire() as conn:
        await conn.execute(
            """update private.veto_provider_onboarding_sessions
               set connection_id=$1, outcome=$2
               where session_hash=$3 and tenant_id=$4 and owner_subject=$5""",
            connection_id, outcome[:80], session_hash, verified.tenant_id, verified.subject,
        )


async def connect_get(request: Request) -> Response:
    try:
        provider = request.path_params["provider"].upper()
        session = request.query_params.get("session", "")
        signature = request.query_params.get("sig", "")
        verified = verify_onboarding_handoff(session, signature)
        if verified.provider != provider:
            raise ValueError("provider does not match onboarding session")
        page = credential_form_html(provider)
        hidden = (
            f"<input type='hidden' name='session' value='{html.escape(session, quote=True)}'>"
            f"<input type='hidden' name='sig' value='{html.escape(signature, quote=True)}'>"
        )
        page = page.replace("<button type='submit'>", hidden + "<button type='submit'>")
        return _html(page)
    except Exception:
        return _html(_message("Connection link unavailable", "This secure connection link is invalid or expired. Start a new connection from ChatGPT."), 400)


async def connect_post(request: Request) -> Response:
    pool: asyncpg.Pool = request.app.state.pool
    store: FileCredentialStore = request.app.state.store
    resolver: FileCredentialResolver = request.app.state.resolver
    verified = None
    reference: str | None = None
    connection_id: str | None = None
    consumed = False
    try:
        body = (await request.body()).decode("utf-8")
        form = {key: values[-1] for key, values in parse_qs(body, keep_blank_values=True).items()}
        verified = verify_onboarding_handoff(str(form.get("session") or ""), str(form.get("sig") or ""))
        provider = request.path_params["provider"].upper()
        if verified.provider != provider:
            raise ValueError("provider does not match onboarding session")
        api_key, api_secret = validate_credential_submission(form)
        await _consume_session(pool, verified)
        consumed = True
        principal = PrivatePrincipal(verified.subject, verified.tenant_id, ("portfolio:read",), verified.issued_at, verified.expires_at)
        reference = f"onboard_{verified.session_id.replace('-', '_')}"
        version = "v1"
        await store.put(reference, version, api_key=api_key, api_secret=api_secret)
        lifecycle = ProviderConnectionLifecycle(pool, resolver=resolver)
        pending = await lifecycle.create_pending(principal, provider=provider, credential_reference=reference, credential_version=version)
        connection_id = pending.connection_id
        result = await onboard_provider_connection(pool, principal=principal, connection_id=pending.connection_id, credential_resolver=resolver)
        await _mark_outcome(pool, verified, connection_id=pending.connection_id, outcome=result.status)
        if result.status != "ACTIVE":
            await store.delete_reference(reference)
            return _html(_message("Connection rejected", "VETO could not verify this key as strictly read-only. Create a new read-only API key with trading, transfers and withdrawals disabled, then try again."), 400)
        return _html(_message("Connected to VETO", f"{provider.title()} is connected in read-only mode and the first portfolio sync completed. You can return to ChatGPT."))
    except Exception:
        if reference is not None:
            try:
                await store.delete_reference(reference)
            except Exception:
                pass
        if consumed and verified is not None:
            try:
                await _mark_outcome(pool, verified, connection_id=connection_id, outcome="FAILED")
            except Exception:
                pass
        return _html(_message("Connection failed", "VETO could not complete this secure connection. Start a new connection from ChatGPT and try again."), 400)


async def health(_: Request) -> Response:
    return PlainTextResponse("ok", headers={"cache-control": "no-store"})


async def ready(request: Request) -> Response:
    config = validate_onboarding_config()
    if not config.ready:
        return JSONResponse({"status": "NOT_READY", "errors": list(config.errors)}, status_code=503, headers={"cache-control": "no-store"})
    try:
        async with request.app.state.pool.acquire() as conn:
            await conn.fetchval("select 1")
    except Exception:
        return JSONResponse({"status": "NOT_READY", "errors": ["database unavailable"]}, status_code=503, headers={"cache-control": "no-store"})
    return JSONResponse({"status": "READY", "service": "provider-onboarding", "sync_mode": "COLOCATED" if _sync_colocated() else "EXTERNAL"}, headers={"cache-control": "no-store"})


async def _startup() -> None:
    config = validate_onboarding_config()
    if not config.ready:
        raise RuntimeError("provider onboarding configuration invalid: " + "; ".join(config.errors))
    app.state.pool = await create_pool()
    app.state.store = FileCredentialStore()
    app.state.resolver = FileCredentialResolver()
    app.state.sync_task = None
    if _sync_colocated():
        app.state.sync_task = asyncio.create_task(
            run_provider_sync_forever(app.state.pool, credential_resolver=app.state.resolver),
            name="veto-provider-sync",
        )


async def _shutdown() -> None:
    task = getattr(app.state, "sync_task", None)
    if task is not None:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    await app.state.pool.close()


app = Starlette(debug=False, routes=[Route("/healthz", health, methods=["GET"]), Route("/readyz", ready, methods=["GET"]), Route("/connect/{provider}", connect_get, methods=["GET"]), Route("/connect/{provider}", connect_post, methods=["POST"])], on_startup=[_startup], on_shutdown=[_shutdown])


def main() -> None:
    import uvicorn
    port = int(os.getenv("PORT", os.getenv("VETO_PROVIDER_ONBOARDING_PORT", "8080")))
    uvicorn.run(app, host=os.getenv("VETO_PROVIDER_ONBOARDING_HOST", "0.0.0.0"), port=port, log_level="info", access_log=False)


if __name__ == "__main__":
    main()
