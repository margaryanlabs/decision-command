from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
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


def _validate_credential_dir(env: Mapping[str, str], errors: list[str], warnings: list[str]) -> None:
    credential_dir = str(env.get("VETO_PROVIDER_CREDENTIAL_DIR") or "").strip()
    if not credential_dir:
        errors.append("VETO_PROVIDER_CREDENTIAL_DIR is required")
        return
    path = Path(credential_dir).expanduser()
    if path.exists() and not path.is_dir():
        errors.append("VETO_PROVIDER_CREDENTIAL_DIR must be a directory")
    railway_mount = str(env.get("RAILWAY_VOLUME_MOUNT_PATH") or "").strip()
    if railway_mount:
        try:
            configured = path.resolve(strict=False)
            mounted = Path(railway_mount).expanduser().resolve(strict=False)
        except Exception:
            errors.append("Railway credential volume path could not be resolved")
        else:
            if configured != mounted:
                errors.append("VETO_PROVIDER_CREDENTIAL_DIR must equal RAILWAY_VOLUME_MOUNT_PATH on Railway")
    elif env.get("RAILWAY_ENVIRONMENT"):
        warnings.append("Railway environment detected but no persistent volume mount is visible")


def validate_mcp_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors)
    _strong_secret(env.get("VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET", ""), "VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET", errors)
    path = env.get("VETO_MCP_PATH", "/mcp")
    if path != "/mcp":
        errors.append("VETO_MCP_PATH must be /mcp for the mounted production HTTP server")
    if env.get("VETO_ENV", "production").lower() != "production":
        warnings.append("VETO_ENV is not production")
    return ProductionConfigCheck("chatgpt-mcp", not errors, tuple(errors), tuple(warnings))


def validate_onboarding_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors)
    _strong_secret(env.get("VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", ""), "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", errors)
    base_url = env.get("VETO_PROVIDER_ONBOARDING_BASE_URL", "")
    _https_url(base_url, "VETO_PROVIDER_ONBOARDING_BASE_URL", errors)
    _validate_credential_dir(env, errors, warnings)
    colocated = str(env.get("VETO_PROVIDER_SYNC_IN_ONBOARDING", "true")).strip().lower() in {"1", "true", "yes", "on"}
    if colocated:
        _validate_sync_interval(env, errors)
    if env.get("VETO_ENV", "production").lower() != "production":
        warnings.append("VETO_ENV is not production")
    return ProductionConfigCheck("provider-onboarding", not errors, tuple(errors), tuple(warnings))


def validate_provider_sync_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors)
    _validate_credential_dir(env, errors, warnings)
    _validate_sync_interval(env, errors)
    return ProductionConfigCheck("provider-sync", not errors, tuple(errors), tuple(warnings))
