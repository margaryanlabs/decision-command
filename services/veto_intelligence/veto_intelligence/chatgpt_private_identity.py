from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from typing import Any


PRIVATE_IDENTITY_VERSION = "veto-private-principal-v1"


class PrivateIdentityError(ValueError):
    pass


@dataclass(slots=True, frozen=True)
class PrivatePrincipal:
    subject: str
    tenant_id: str
    scopes: tuple[str, ...]
    issued_at: int
    expires_at: int
    version: str = PRIVATE_IDENTITY_VERSION

    def require_scope(self, scope: str) -> None:
        if scope not in self.scopes:
            raise PrivateIdentityError(f"missing required private scope: {scope}")


def _b64url_decode(value: str) -> bytes:
    try:
        padded = value + "=" * (-len(value) % 4)
        return base64.urlsafe_b64decode(padded.encode("ascii"))
    except Exception as exc:
        raise PrivateIdentityError("invalid principal envelope encoding") from exc


def _clean_identifier(value: Any, name: str) -> str:
    result = str(value or "").strip()
    if not result or len(result) > 160:
        raise PrivateIdentityError(f"{name} is missing or invalid")
    if any(ch.isspace() for ch in result):
        raise PrivateIdentityError(f"{name} must not contain whitespace")
    return result


def verify_private_principal(
    envelope: str,
    signature: str,
    *,
    signing_secret: str,
    now: int | None = None,
    maximum_clock_skew_seconds: int = 60,
) -> PrivatePrincipal:
    """Verify identity asserted by a trusted OAuth/gateway layer.

    The MCP tool layer must never construct this envelope from user prompt fields. The
    future OAuth/gateway is responsible for authentication and for signing the canonical
    base64url payload before it reaches VETO private services.
    """
    if not signing_secret or len(signing_secret) < 32:
        raise PrivateIdentityError("private principal signing secret is not configured securely")
    if not envelope or not signature:
        raise PrivateIdentityError("authenticated private principal is required")

    expected = hmac.new(signing_secret.encode("utf-8"), envelope.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature.strip().lower()):
        raise PrivateIdentityError("private principal signature is invalid")

    try:
        payload = json.loads(_b64url_decode(envelope))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise PrivateIdentityError("private principal payload is invalid") from exc
    if not isinstance(payload, dict):
        raise PrivateIdentityError("private principal payload must be an object")
    if payload.get("version") != PRIVATE_IDENTITY_VERSION:
        raise PrivateIdentityError("unsupported private principal version")

    subject = _clean_identifier(payload.get("subject"), "subject")
    tenant_id = _clean_identifier(payload.get("tenant_id"), "tenant_id")
    raw_scopes = payload.get("scopes")
    if not isinstance(raw_scopes, list) or len(raw_scopes) > 32:
        raise PrivateIdentityError("scopes must be a bounded list")
    scopes = tuple(sorted({_clean_identifier(scope, "scope") for scope in raw_scopes}))

    try:
        issued_at = int(payload["issued_at"])
        expires_at = int(payload["expires_at"])
    except (KeyError, TypeError, ValueError) as exc:
        raise PrivateIdentityError("issued_at/expires_at are required integer timestamps") from exc
    if expires_at <= issued_at:
        raise PrivateIdentityError("private principal expiry must be after issue time")
    if expires_at - issued_at > 3600:
        raise PrivateIdentityError("private principal lifetime exceeds one hour")

    current = int(time.time()) if now is None else int(now)
    if issued_at > current + maximum_clock_skew_seconds:
        raise PrivateIdentityError("private principal was issued in the future")
    if expires_at < current - maximum_clock_skew_seconds:
        raise PrivateIdentityError("private principal has expired")

    return PrivatePrincipal(
        subject=subject,
        tenant_id=tenant_id,
        scopes=scopes,
        issued_at=issued_at,
        expires_at=expires_at,
    )
