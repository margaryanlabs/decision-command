from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Mapping


ENVIRONMENT_CONTRACT_VERSION = "environment-contract-v1"


class EnvironmentTier(StrEnum):
    LOCAL = "LOCAL"
    PAPER = "PAPER"
    SHADOW = "SHADOW"
    ASSISTED = "ASSISTED"
    LIVE_CANARY = "LIVE_CANARY"
    AUTONOMOUS = "AUTONOMOUS"


@dataclass(slots=True, frozen=True)
class EnvironmentRequirement:
    name: str
    required_from: EnvironmentTier
    secret: bool = False


@dataclass(slots=True, frozen=True)
class EnvironmentValidation:
    tier: EnvironmentTier
    valid: bool
    missing: tuple[str, ...]
    forbidden: tuple[str, ...]
    version: str = ENVIRONMENT_CONTRACT_VERSION


_TIER_ORDER = {
    EnvironmentTier.LOCAL: 0,
    EnvironmentTier.PAPER: 1,
    EnvironmentTier.SHADOW: 2,
    EnvironmentTier.ASSISTED: 3,
    EnvironmentTier.LIVE_CANARY: 4,
    EnvironmentTier.AUTONOMOUS: 5,
}


DEFAULT_REQUIREMENTS = (
    EnvironmentRequirement("VETO_RUNTIME_ENV", EnvironmentTier.LOCAL),
    EnvironmentRequirement("VETO_EXECUTION_MODE", EnvironmentTier.PAPER),
    EnvironmentRequirement("VETO_SUPABASE_URL", EnvironmentTier.ASSISTED),
    EnvironmentRequirement("VETO_SUPABASE_SERVICE_ROLE_KEY", EnvironmentTier.ASSISTED, True),
    EnvironmentRequirement("VETO_CLICKHOUSE_URL", EnvironmentTier.SHADOW),
    EnvironmentRequirement("VETO_CLICKHOUSE_USER", EnvironmentTier.SHADOW),
    EnvironmentRequirement("VETO_CLICKHOUSE_PASSWORD", EnvironmentTier.SHADOW, True),
    EnvironmentRequirement("VETO_WORKER_LEASE_KEY", EnvironmentTier.SHADOW, True),
    EnvironmentRequirement("VETO_BYBIT_CREDENTIAL_REF", EnvironmentTier.LIVE_CANARY, True),
)


FORBIDDEN_BROWSER_SECRETS = (
    "VETO_SUPABASE_SERVICE_ROLE_KEY",
    "VETO_CLICKHOUSE_PASSWORD",
    "VETO_WORKER_LEASE_KEY",
    "VETO_BYBIT_CREDENTIAL_REF",
)


def validate_environment(
    environment: Mapping[str, str],
    *,
    tier: EnvironmentTier,
    browser_exposed_names: tuple[str, ...] = (),
    requirements: tuple[EnvironmentRequirement, ...] = DEFAULT_REQUIREMENTS,
) -> EnvironmentValidation:
    missing: list[str] = []
    forbidden: list[str] = []
    rank = _TIER_ORDER[tier]

    for requirement in requirements:
        if _TIER_ORDER[requirement.required_from] <= rank:
            if not environment.get(requirement.name, "").strip():
                missing.append(requirement.name)

    exposed = set(browser_exposed_names)
    for name in FORBIDDEN_BROWSER_SECRETS:
        if name in exposed:
            forbidden.append(name)

    mode = environment.get("VETO_EXECUTION_MODE", "").strip().upper()
    if tier in {EnvironmentTier.LIVE_CANARY, EnvironmentTier.AUTONOMOUS} and mode not in {tier.value}:
        forbidden.append("VETO_EXECUTION_MODE_MISMATCH")

    missing = list(dict.fromkeys(missing))
    forbidden = list(dict.fromkeys(forbidden))
    return EnvironmentValidation(tier, not missing and not forbidden, tuple(missing), tuple(forbidden))
