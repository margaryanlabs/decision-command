from __future__ import annotations

import os
from dataclasses import dataclass

EXTERNAL_PROVIDER_REGISTRY_VERSION = "external-provider-registry-v2-auth-timeouts"


@dataclass(frozen=True, slots=True)
class ExternalProviderConfig:
    provider: str
    enabled: bool
    model_id: str | None
    endpoint: str | None
    runtime_class: str
    api_token: str | None = None
    timeout_seconds: float = 8.0
    grants_decision_authority: bool = False
    grants_risk_authority: bool = False
    grants_execution_authority: bool = False


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_timeout(name: str, default: float) -> float:
    raw = (os.getenv(name) or "").strip()
    if not raw:
        return default
    try:
        value = float(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be numeric") from exc
    if not 1.0 <= value <= 120.0:
        raise RuntimeError(f"{name} must be within 1..120 seconds")
    return value


def load_external_provider_registry() -> tuple[ExternalProviderConfig, ...]:
    """Load optional specialized-model providers without making them hard deps.

    VETO core remains healthy when Kronos/FinGPT/FinRL runtimes are absent. Enabling
    a provider only makes evidence available; it never grants decision/risk/execution
    authority. Provider secrets are transport credentials only and never become
    model/risk/execution authority.
    """
    return (
        ExternalProviderConfig(
            provider="KRONOS",
            enabled=_env_bool("VETO_KRONOS_ENABLED"),
            model_id=os.getenv("VETO_KRONOS_MODEL_ID", "NeoQuasar/Kronos-small"),
            endpoint=os.getenv("VETO_KRONOS_ENDPOINT"),
            runtime_class="MARKET_FOUNDATION_MODEL",
            api_token=os.getenv("VETO_KRONOS_API_TOKEN"),
            timeout_seconds=_env_timeout("VETO_KRONOS_TIMEOUT_SECONDS", 45.0),
        ),
        ExternalProviderConfig(
            provider="FINGPT",
            enabled=_env_bool("VETO_FINGPT_ENABLED"),
            model_id=os.getenv("VETO_FINGPT_MODEL_ID"),
            endpoint=os.getenv("VETO_FINGPT_ENDPOINT"),
            runtime_class="FINANCIAL_NARRATIVE_MODEL",
            api_token=os.getenv("VETO_FINGPT_API_TOKEN"),
            timeout_seconds=_env_timeout("VETO_FINGPT_TIMEOUT_SECONDS", 12.0),
        ),
        ExternalProviderConfig(
            provider="FINRL_POLICY",
            enabled=_env_bool("VETO_FINRL_ENABLED"),
            model_id=os.getenv("VETO_FINRL_POLICY_ID"),
            endpoint=os.getenv("VETO_FINRL_ENDPOINT"),
            runtime_class="SHADOW_RESEARCH_POLICY",
            api_token=os.getenv("VETO_FINRL_API_TOKEN"),
            timeout_seconds=_env_timeout("VETO_FINRL_TIMEOUT_SECONDS", 12.0),
        ),
        ExternalProviderConfig(
            provider="TRADING_AGENTS",
            enabled=_env_bool("VETO_TRADING_AGENTS_ENABLED"),
            model_id=os.getenv("VETO_TRADING_AGENTS_MODEL_ID"),
            endpoint=os.getenv("VETO_TRADING_AGENTS_ENDPOINT"),
            runtime_class="ADVERSARIAL_RESEARCH_COUNCIL",
            api_token=os.getenv("VETO_TRADING_AGENTS_API_TOKEN"),
            timeout_seconds=_env_timeout("VETO_TRADING_AGENTS_TIMEOUT_SECONDS", 20.0),
        ),
    )
