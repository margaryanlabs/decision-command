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


def _database_url(env: Mapping[str, str]) -> str:
    return str(env.get("VETO_DB_URL") or env.get("DATABASE_URL") or "").strip()


def _require_database(env: Mapping[str, str], errors: list[str], warnings: list[str]) -> None:
    if not _database_url(env):
        errors.append("VETO_DB_URL (or DATABASE_URL compatibility alias) is required")
    elif not env.get("VETO_DB_URL") and env.get("DATABASE_URL"):
        warnings.append("DATABASE_URL compatibility alias is in use; prefer VETO_DB_URL")


def _https_url(value: str, name: str, errors: list[str]) -> None:
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        errors.append(f"{name} must be an absolute https:// URL")


def _strong_secret(value: str, name: str, errors: list[str]) -> None:
    if len(value) < 32:
        errors.append(f"{name} must be at least 32 characters")


def validate_mcp_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors, warnings)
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
    _require_database(env, errors, warnings)
    _strong_secret(env.get("VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", ""), "VETO_PROVIDER_ONBOARDING_SIGNING_SECRET", errors)
    base_url = env.get("VETO_PROVIDER_ONBOARDING_BASE_URL", "")
    _https_url(base_url, "VETO_PROVIDER_ONBOARDING_BASE_URL", errors)
    credential_dir = env.get("VETO_PROVIDER_CREDENTIAL_DIR", "")
    if not credential_dir:
        errors.append("VETO_PROVIDER_CREDENTIAL_DIR is required")
    else:
        path = Path(credential_dir).expanduser()
        if path.exists() and not path.is_dir():
            errors.append("VETO_PROVIDER_CREDENTIAL_DIR must be a directory")
    if env.get("VETO_ENV", "production").lower() != "production":
        warnings.append("VETO_ENV is not production")
    return ProductionConfigCheck("provider-onboarding", not errors, tuple(errors), tuple(warnings))


def validate_provider_sync_config(source: Mapping[str, str] | None = None) -> ProductionConfigCheck:
    env = _env(source)
    errors: list[str] = []
    warnings: list[str] = []
    _require_database(env, errors, warnings)
    if not env.get("VETO_PROVIDER_CREDENTIAL_DIR"):
        errors.append("VETO_PROVIDER_CREDENTIAL_DIR is required")
    raw_interval = env.get("VETO_PROVIDER_SYNC_INTERVAL_SECONDS", "60")
    try:
        interval = int(raw_interval)
    except ValueError:
        errors.append("VETO_PROVIDER_SYNC_INTERVAL_SECONDS must be an integer")
    else:
        if interval < 15 or interval > 3600:
            errors.append("VETO_PROVIDER_SYNC_INTERVAL_SECONDS must be between 15 and 3600")
    return ProductionConfigCheck("provider-sync", not errors, tuple(errors), tuple(warnings))
