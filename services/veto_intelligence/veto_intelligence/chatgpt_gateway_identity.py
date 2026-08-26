from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass
from typing import Any, Mapping

from .chatgpt_private_identity import PRIVATE_IDENTITY_VERSION, PrivateIdentityError, PrivatePrincipal


GATEWAY_IDENTITY_VERSION = "gateway-identity-v1"


@dataclass(frozen=True)
class VerifiedGatewayIdentity:
    subject: str
    tenant_id: str
    scopes: tuple[str, ...]
    issuer: str
    audience: str
    issued_at: int
    expires_at: int


def _clean(value: Any, name: str, *, max_length: int = 200) -> str:
    result = str(value or "").strip()
    if not result or len(result) > max_length or any(ch.isspace() for ch in result):
        raise PrivateIdentityError(f"{name} is missing or invalid")
    return result


def map_verified_oauth_claims(
    claims: Mapping[str, Any],
    *,
    expected_issuer: str,
    expected_audience: str,
    tenant_claim: str = "tenant_id",
    tenant_mode: str = "claim",
    fixed_tenant_id: str | None = None,
    scopes_claim: str = "scope",
    now: int | None = None,
) -> VerifiedGatewayIdentity:
    """Map already cryptographically verified OAuth/OIDC claims into VETO identity.

    JWT/JWS signature verification belongs to the gateway's OAuth/OIDC library and must
    happen before this function is called. The tenant boundary can either come from a
    trusted claim or from a server-configured fixed tenant for a single-tenant consumer
    deployment. User-provided prompt data is never consulted.
    """
    issuer = _clean(claims.get("iss"), "issuer", max_length=500)
    if issuer != expected_issuer:
        raise PrivateIdentityError("OAuth issuer does not match configured issuer")

    audience_raw = claims.get("aud")
    audiences = [audience_raw] if isinstance(audience_raw, str) else audience_raw
    if not isinstance(audiences, list) or expected_audience not in [str(item) for item in audiences]:
        raise PrivateIdentityError("OAuth audience does not include VETO gateway audience")

    subject = _clean(claims.get("sub"), "subject")
    normalized_tenant_mode = str(tenant_mode or "claim").strip().lower()
    if normalized_tenant_mode == "claim":
        tenant_id = _clean(claims.get(tenant_claim), "tenant_id")
    elif normalized_tenant_mode == "fixed":
        tenant_id = _clean(fixed_tenant_id, "fixed_tenant_id")
    else:
        raise PrivateIdentityError("tenant_mode must be claim or fixed")

    raw_scopes = claims.get(scopes_claim, "")
    if isinstance(raw_scopes, str):
        parsed_scopes = [item for item in raw_scopes.split() if item]
    elif isinstance(raw_scopes, list):
        parsed_scopes = [str(item).strip() for item in raw_scopes if str(item).strip()]
    else:
        raise PrivateIdentityError("OAuth scopes claim is invalid")
    allowed_private = {"portfolio:read"}
    scopes = tuple(sorted(set(parsed_scopes).intersection(allowed_private)))

    try:
        issued_at = int(claims["iat"])
        expires_at = int(claims["exp"])
    except (KeyError, TypeError, ValueError) as exc:
        raise PrivateIdentityError("OAuth iat/exp claims are required") from exc
    current = int(time.time()) if now is None else int(now)
    if expires_at <= issued_at or expires_at - issued_at > 86400:
        raise PrivateIdentityError("OAuth token lifetime is invalid")
    if issued_at > current + 60 or expires_at < current - 60:
        raise PrivateIdentityError("OAuth token is not currently valid")

    return VerifiedGatewayIdentity(subject, tenant_id, scopes, issuer, expected_audience, issued_at, expires_at)


def sign_veto_private_principal(
    identity: VerifiedGatewayIdentity,
    *,
    signing_secret: str | None = None,
    lifetime_seconds: int = 300,
    now: int | None = None,
) -> tuple[str, str, PrivatePrincipal]:
    secret = signing_secret if signing_secret is not None else os.getenv("VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET", "")
    if len(secret) < 32:
        raise PrivateIdentityError("private principal signing secret is not configured securely")
    if lifetime_seconds < 30 or lifetime_seconds > 900:
        raise PrivateIdentityError("private principal lifetime must be between 30 and 900 seconds")
    current = int(time.time()) if now is None else int(now)
    expiry = min(current + lifetime_seconds, identity.expires_at)
    if expiry <= current:
        raise PrivateIdentityError("upstream OAuth identity has expired")

    payload = {
        "version": PRIVATE_IDENTITY_VERSION,
        "subject": identity.subject,
        "tenant_id": identity.tenant_id,
        "scopes": list(identity.scopes),
        "issued_at": current,
        "expires_at": expiry,
        "source": GATEWAY_IDENTITY_VERSION,
    }
    encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()).decode().rstrip("=")
    signature = hmac.new(secret.encode(), encoded.encode("ascii"), hashlib.sha256).hexdigest()
    return encoded, signature, PrivatePrincipal(identity.subject, identity.tenant_id, identity.scopes, current, expiry)
