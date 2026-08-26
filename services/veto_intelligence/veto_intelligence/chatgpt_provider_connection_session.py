from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlencode

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_provider_connections import sanitize_provider

SESSION_VERSION = "provider-onboarding-session-v1"
DEFAULT_TTL_SECONDS = 600


@dataclass(frozen=True)
class ProviderOnboardingSession:
    session_id: str
    provider: str
    expires_at: int
    connect_url: str


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _sign(payload: str, secret: str) -> str:
    return hmac.new(secret.encode(), payload.encode(), hashlib.sha256).hexdigest()


def _secret(explicit: str | None = None) -> str:
    value = explicit if explicit is not None else os.getenv("VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", "")
    if len(value) < 32:
        raise RuntimeError("VETO_PROVIDER_ONBOARDING_SIGNING_SECRET must be at least 32 characters")
    return value


def _base_url(explicit: str | None = None) -> str:
    value = (explicit if explicit is not None else os.getenv("VETO_PROVIDER_ONBOARDING_BASE_URL", "")).strip()
    if not value.startswith("https://"):
        raise RuntimeError("VETO_PROVIDER_ONBOARDING_BASE_URL must be an https:// URL")
    return value.rstrip("/")


def create_provider_onboarding_session(
    principal: PrivatePrincipal,
    *,
    provider: str,
    ttl_seconds: int = DEFAULT_TTL_SECONDS,
    signing_secret: str | None = None,
    base_url: str | None = None,
) -> ProviderOnboardingSession:
    """Create a short-lived signed handoff to a secure credential-entry page.

    No provider API key/secret is accepted here or returned to ChatGPT. The signed
    envelope binds the secure page session to the already authenticated owner/tenant.
    """
    principal.require_scope("portfolio:read")
    clean_provider = sanitize_provider(provider)
    ttl = int(ttl_seconds)
    if ttl < 60 or ttl > 1800:
        raise ValueError("onboarding session ttl must be between 60 and 1800 seconds")
    now = int(time.time())
    expires_at = now + ttl
    session_id = f"pcs_{secrets.token_urlsafe(18)}"
    envelope = {
        "v": SESSION_VERSION,
        "sid": session_id,
        "provider": clean_provider,
        "subject": principal.subject,
        "tenant_id": principal.tenant_id,
        "iat": now,
        "exp": expires_at,
        "nonce": secrets.token_hex(12),
    }
    encoded = _b64url(json.dumps(envelope, separators=(",", ":"), sort_keys=True).encode())
    signature = _sign(encoded, _secret(signing_secret))
    query = urlencode({"session": encoded, "sig": signature})
    connect_url = f"{_base_url(base_url)}/connect/{clean_provider.lower()}?{query}"
    return ProviderOnboardingSession(session_id, clean_provider, expires_at, connect_url)


def public_onboarding_payload(session: ProviderOnboardingSession) -> dict[str, Any]:
    return {
        "status": "SECURE_HANDOFF_REQUIRED",
        "provider": session.provider,
        "expires_at": session.expires_at,
        "connect_url": session.connect_url,
        "secret_entry": "EXTERNAL_SECURE_PAGE_ONLY",
        "boundary": "Never paste provider API keys or secrets into ChatGPT. The secure page accepts credentials and VETO only returns connection status to ChatGPT.",
        "version": SESSION_VERSION,
    }
