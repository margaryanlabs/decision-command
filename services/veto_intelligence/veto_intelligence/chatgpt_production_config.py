from __future__ import annotations

import base64
import os
from dataclasses import dataclass
from typing import Mapping
from urllib.parse import urlparse


@dataclass(frozen=True)
class ProductionConfigCheck:
    service: str
    ready: bool
    errors: tuple[str, ...]
    warnings: tuple[str, ...]


def _env(source: Mapping[str, str] | None = None) -> Mapping[str, str]:
    return os.environ if source is None else source


def _require_database(env: Mapping[str, str], errors: list[str]) -> None:
    if not str(env.get("VETO_DB_URL") or "").strip():
        errors.append("VETO_DB_URL is required")


def _https_url(value: str, name: str, errors: list[str]) -> None:
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        errors.append(f"{name} must be an absolute https:// URL")


def _gateway_upstream_url(value: str, errors: list[str]) -> None:
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        errors.append("VETO_MCP_UPSTREAM_URL must be an absolute HTTP(S) URL")
        return
    host = (parsed.hostname or "").lower()
    if parsed.scheme == "http" and not host.endswith(".railway.internal"):
        errors.append("plaintext VETO_MCP_UPSTREAM_URL is allowed only on Railway private networking")


def _strong_secret(value: str, name: str, errors: list[str]) -> None:
    if len(value) < 32:
        errors.append(f"{name} must be at least 32 characters")


def _validate_sync_interval(env: Mapping[str, str], errors: list[str]) -> None:
    raw_interval = str(env.get("VETO_PROVIDER_SYNC_INTERVAL_SECONDS", "60"))
    try:
        interval = int(raw_interval)
    except ValueError:
        errors.append("VETO_PROVIDER_SYNC_INTERVAL_SECONDS must be an integer")
    else:
        if interval < 15 or interval > 3600:
            errors.append("VETO_PROVIDER_SYNC_INTERVAL_SECONDS must be between 15 and 3600")


def _validate_credential_master_key(env: Mapping[str, str], errors: list[str]) -> None:
    raw = str(env.get("VETO_PROVIDER_CREDENTIAL_MASTER_KEY") or "").strip()
    if not raw:
        errors.append("VETO_PROVIDER_CREDENTIAL_MASTER_KEY is required")
        return
    try:
        decoded = base64.urlsafe_b64decode(raw.encode())
    except Exception:
        errors.append("VETO_PROVIDER_CREDENTIAL_MASTER_KEY must be urlsafe-base64")
        return
    if len(decoded) != 32:
        errors.append("VETO_PROVIDER_CREDENTIAL_MASTER_KEY must decode to exactly 32 bytes")
    key_version = str(env.get("VETO_PROVIDER_CREDENTIAL_KEY_VERSION") or "v1").strip()
    if not key_version or len(key_version) > 80:
        errors.append("VETO_PROVIDER_CREDENTIAL_KEY_VERSION must be 1..80 characters")


def validate_mcp_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors)
    principal_secret = str(env.get("VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET") or "")
    gateway_secret = str(env.get("VETO_TRUSTED_GATEWAY_SHARED_SECRET") or "")
    _strong_secret(principal_secret, "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET", errors)
    _strong_secret(gateway_secret, "VETO_TRUSTED_GATEWAY_SHARED_SECRET", errors)
    if principal_secret and gateway_secret and principal_secret == gateway_secret:
        errors.append("VETO_TRUSTED_GATEWAY_SHARED_SECRET must differ from VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET")
    path = env.get("VETO_MCP_PATH", "/mcp")
    if path != "/mcp":
        errors.append("VETO_MCP_PATH must be /mcp for the mounted production HTTP server")
    if env.get("VETO_ENV", "production").lower() != "production":
        warnings.append("VETO_ENV is not production")
    return ProductionConfigCheck("chatgpt-mcp", not errors, tuple(errors), tuple(warnings))


def validate_auth_gateway_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []

    issuer = str(env.get("VETO_OIDC_ISSUER") or "").strip().rstrip("/")
    _https_url(issuer, "VETO_OIDC_ISSUER", errors)
    audience = str(env.get("VETO_OIDC_AUDIENCE") or "").strip()
    if not audience or len(audience) > 300:
        errors.append("VETO_OIDC_AUDIENCE must be 1..300 characters")

    jwks_url = str(env.get("VETO_OIDC_JWKS_URL") or "").strip()
    if jwks_url:
        _https_url(jwks_url, "VETO_OIDC_JWKS_URL", errors)

    _gateway_upstream_url(str(env.get("VETO_MCP_UPSTREAM_URL") or "").strip(), errors)
    principal_secret = str(env.get("VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET") or "")
    gateway_secret = str(env.get("VETO_TRUSTED_GATEWAY_SHARED_SECRET") or "")
    _strong_secret(principal_secret, "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET", errors)
    _strong_secret(gateway_secret, "VETO_TRUSTED_GATEWAY_SHARED_SECRET", errors)
    if principal_secret and gateway_secret and principal_secret == gateway_secret:
        errors.append("VETO_TRUSTED_GATEWAY_SHARED_SECRET must differ from VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET")

    tenant_mode = str(env.get("VETO_OIDC_TENANT_MODE") or "claim").strip().lower()
    if tenant_mode not in {"claim", "fixed"}:
        errors.append("VETO_OIDC_TENANT_MODE must be claim or fixed")
    elif tenant_mode == "fixed":
        fixed_tenant = str(env.get("VETO_OIDC_FIXED_TENANT_ID") or "").strip()
        if not fixed_tenant or len(fixed_tenant) > 200 or any(ch.isspace() for ch in fixed_tenant):
            errors.append("VETO_OIDC_FIXED_TENANT_ID is required and must be a compact identifier in fixed mode")
    else:
        tenant_claim = str(env.get("VETO_OIDC_TENANT_CLAIM") or "tenant_id").strip()
        if not tenant_claim or len(tenant_claim) > 100 or any(ch.isspace() for ch in tenant_claim):
            errors.append("VETO_OIDC_TENANT_CLAIM must be a compact claim name")

    scopes_claim = str(env.get("VETO_OIDC_SCOPES_CLAIM") or "scope").strip()
    if not scopes_claim or len(scopes_claim) > 100 or any(ch.isspace() for ch in scopes_claim):
        errors.append("VETO_OIDC_SCOPES_CLAIM must be a compact claim name")

    if env.get("VETO_ENV", "production").lower() != "production":
        warnings.append("VETO_ENV is not production")
    return ProductionConfigCheck("auth-gateway", not errors, tuple(errors), tuple(warnings))


def validate_onboarding_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors)
    _strong_secret(env.get("VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", ""), "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", errors)
    base_url = env.get("VETO_PROVIDER_ONBOARDING_BASE_URL", "")
    _https_url(base_url, "VETO_PROVIDER_ONBOARDING_BASE_URL", errors)
    _validate_credential_master_key(env, errors)
    if env.get("VETO_ENV", "production").lower() != "production":
        warnings.append("VETO_ENV is not production")
    return ProductionConfigCheck("provider-onboarding", not errors, tuple(errors), tuple(warnings))


def validate_provider_sync_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors)
    _validate_credential_master_key(env, errors)
    _validate_sync_interval(env, errors)
    return ProductionConfigCheck("provider-sync", not errors, tuple(errors), tuple(warnings))
