from __future__ import annotations

import os
from collections.abc import Mapping

from .chatgpt_private_identity import PrivateIdentityError, PrivatePrincipal, verify_private_principal


PRIVATE_PRINCIPAL_HEADER = "x-veto-principal"
PRIVATE_SIGNATURE_HEADER = "x-veto-principal-signature"
PRIVATE_REQUEST_AUTH_VERSION = "private-request-auth-v1"


def _header(headers: Mapping[str, str], name: str) -> str | None:
    target = name.lower()
    for key, value in headers.items():
        if str(key).lower() == target:
            result = str(value or "").strip()
            return result or None
    return None


def principal_from_trusted_headers(
    headers: Mapping[str, str],
    *,
    signing_secret: str | None = None,
    required: bool = False,
) -> PrivatePrincipal | None:
    """Verify a short-lived principal forwarded by the trusted OAuth/gateway layer.

    Header values alone are never trusted. The principal envelope must have a valid
    HMAC signature under the server-side signing secret. Public callers that omit both
    headers remain unauthenticated; partial/tampered auth always fails closed.
    """
    envelope = _header(headers, PRIVATE_PRINCIPAL_HEADER)
    signature = _header(headers, PRIVATE_SIGNATURE_HEADER)
    if envelope is None and signature is None:
        if required:
            raise PrivateIdentityError("authenticated private principal is required")
        return None
    if envelope is None or signature is None:
        raise PrivateIdentityError("private principal envelope and signature must both be present")

    secret = signing_secret if signing_secret is not None else os.getenv("VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET", "")
    return verify_private_principal(envelope, signature, signing_secret=secret)


def private_auth_status(
    headers: Mapping[str, str],
    *,
    signing_secret: str | None = None,
) -> dict[str, object]:
    """Return non-sensitive request-auth readiness for diagnostics/routing."""
    try:
        principal = principal_from_trusted_headers(headers, signing_secret=signing_secret)
    except PrivateIdentityError as exc:
        return {
            "status": "AUTH_INVALID",
            "authenticated": False,
            "reason": str(exc),
            "version": PRIVATE_REQUEST_AUTH_VERSION,
        }
    if principal is None:
        return {
            "status": "PUBLIC_ONLY",
            "authenticated": False,
            "version": PRIVATE_REQUEST_AUTH_VERSION,
        }
    return {
        "status": "AUTHENTICATED",
        "authenticated": True,
        "scopes": sorted(principal.scopes),
        "expires_at": principal.expires_at,
        "version": PRIVATE_REQUEST_AUTH_VERSION,
        "boundary": "Owner and tenant identifiers are intentionally not exposed in status output.",
    }
