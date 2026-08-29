from __future__ import annotations

import base64
import hashlib
import hmac
import html
import json
import os
import time
from dataclasses import dataclass
from typing import Any, Mapping

from .chatgpt_provider_connection_session import SESSION_VERSION
from .chatgpt_private_provider_connections import sanitize_provider


@dataclass(frozen=True)
class VerifiedOnboardingSession:
    session_id: str
    provider: str
    subject: str
    tenant_id: str
    issued_at: int
    expires_at: int


def _secret(explicit: str | None = None) -> str:
    value = explicit if explicit is not None else os.getenv("VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", "")
    if len(value) < 32:
        raise RuntimeError("VETO_PROVIDER_ONBOARDING_SIGNING_SECRET must be at least 32 characters")
    return value


def verify_onboarding_handoff(session: str, signature: str, *, signing_secret: str | None = None, now: int | None = None) -> VerifiedOnboardingSession:
    if not session or not signature:
        raise ValueError("session and signature are required")
    expected = hmac.new(_secret(signing_secret).encode(), session.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        raise ValueError("invalid onboarding signature")
    try:
        padded = session + "=" * (-len(session) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode()).decode())
    except Exception as exc:
        raise ValueError("invalid onboarding session") from exc
    if payload.get("v") != SESSION_VERSION:
        raise ValueError("unsupported onboarding session version")
    current = int(time.time()) if now is None else int(now)
    issued = int(payload.get("iat") or 0)
    expires = int(payload.get("exp") or 0)
    if issued <= 0 or expires <= issued or current < issued - 60 or current >= expires:
        raise ValueError("onboarding session is expired or not yet valid")
    sid = str(payload.get("sid") or "").strip()
    subject = str(payload.get("subject") or "").strip()
    tenant = str(payload.get("tenant_id") or "").strip()
    if not sid or not subject or not tenant:
        raise ValueError("onboarding identity binding is incomplete")
    return VerifiedOnboardingSession(sid, sanitize_provider(str(payload.get("provider") or "")), subject, tenant, issued, expires)


def credential_form_html(provider: str) -> str:
    clean = sanitize_provider(provider)
    title = html.escape(clean.title())
    return f"""<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><meta name='referrer' content='no-referrer'><title>Connect {title} · VETO</title><style>body{{font-family:ui-sans-serif,system-ui;background:#090b0e;color:#f5f7fa;margin:0}}main{{max-width:520px;margin:8vh auto;padding:28px}}.card{{border:1px solid #252b33;border-radius:22px;padding:24px;background:#101318}}h1{{font-size:28px}}label{{display:block;margin:18px 0 7px;color:#aeb8c5}}input{{width:100%;box-sizing:border-box;padding:13px;border-radius:10px;border:1px solid #303843;background:#090b0e;color:#fff}}button{{margin-top:22px;width:100%;padding:14px;border:0;border-radius:12px;font-weight:750}}.note{{font-size:13px;color:#929eae;line-height:1.5}}</style></head><body><main><div class='card'><div class='note'>VETO PRIVATE CONNECTION · READ ONLY</div><h1>Connect {title}</h1><p class='note'>Use a dedicated API key with read permissions only. Trading, transfers and withdrawals must be disabled. Credentials are never sent to ChatGPT.</p><form method='post' autocomplete='off'><label>API key</label><input name='api_key' type='password' required autocomplete='off' spellcheck='false'><label>API secret</label><input name='api_secret' type='password' required autocomplete='new-password' spellcheck='false'><button type='submit'>Verify read-only connection</button></form><p class='note'>VETO will test permissions before activation and reject write-enabled credentials.</p></div></main></body></html>"""


def validate_credential_submission(form: Mapping[str, Any]) -> tuple[str, str]:
    api_key = str(form.get("api_key") or "").strip()
    api_secret = str(form.get("api_secret") or "").strip()
    if len(api_key) < 8 or len(api_secret) < 8:
        raise ValueError("provider credentials are incomplete")
    if len(api_key) > 512 or len(api_secret) > 1024:
        raise ValueError("provider credentials exceed accepted length")
    return api_key, api_secret
