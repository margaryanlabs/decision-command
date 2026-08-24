from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Iterable

from .provider_registry import ProviderRegistry


PROVIDER_ACTIVATION_VERSION = "provider-activation-v1"


class RuntimeFeedState(StrEnum):
    CODE_ONLY = "CODE_ONLY"
    CONFIGURED = "CONFIGURED"
    CONNECTED = "CONNECTED"
    FRESH = "FRESH"
    DECISION_ACTIVE = "DECISION_ACTIVE"
    BLOCKED = "BLOCKED"


@dataclass(slots=True, frozen=True)
class RuntimeProviderState:
    provider_id: str
    state: RuntimeFeedState
    credentials_or_env_ready: bool = False
    connected: bool = False
    freshness_ok: bool = False
    historical_coverage_ok: bool = False
    storage_rights_ok: bool = False
    decision_active: bool = False
    blockers: tuple[str, ...] = ()


@dataclass(slots=True, frozen=True)
class ProviderActivationReport:
    active_for_decision: tuple[str, ...]
    blocked: tuple[str, ...]
    states: tuple[RuntimeProviderState, ...]
    version: str = PROVIDER_ACTIVATION_VERSION


def validate_runtime_provider(
    state: RuntimeProviderState,
    *,
    registry: ProviderRegistry | None = None,
) -> tuple[str, ...]:
    registry = registry or ProviderRegistry()
    registry.get(state.provider_id)  # fail closed on unknown provider

    reasons: list[str] = []
    if state.connected and not state.credentials_or_env_ready:
        reasons.append("CONNECTED_WITHOUT_CONFIG")
    if state.freshness_ok and not state.connected:
        reasons.append("FRESH_WITHOUT_CONNECTION")
    if state.decision_active:
        if not state.connected:
            reasons.append("DECISION_USES_DISCONNECTED_PROVIDER")
        if not state.freshness_ok:
            reasons.append("DECISION_USES_STALE_PROVIDER")
        if not state.storage_rights_ok:
            reasons.append("DECISION_USES_UNCLEARED_STORAGE_RIGHTS")
        if state.state is not RuntimeFeedState.DECISION_ACTIVE:
            reasons.append("DECISION_ACTIVE_STATE_MISMATCH")
    if state.state is RuntimeFeedState.DECISION_ACTIVE and not state.decision_active:
        reasons.append("STATE_CLAIMS_DECISION_ACTIVE_WITHOUT_FLAG")
    reasons.extend(state.blockers)
    return tuple(dict.fromkeys(reasons))


def build_activation_report(
    states: Iterable[RuntimeProviderState],
    *,
    registry: ProviderRegistry | None = None,
) -> ProviderActivationReport:
    registry = registry or ProviderRegistry()
    rows = tuple(states)
    if not rows:
        raise ValueError("at least one provider runtime state is required")
    if len({row.provider_id for row in rows}) != len(rows):
        raise ValueError("provider runtime states must be unique")

    active: list[str] = []
    blocked: list[str] = []
    for row in rows:
        reasons = validate_runtime_provider(row, registry=registry)
        if reasons:
            blocked.extend(f"{row.provider_id}:{reason}" for reason in reasons)
        if row.decision_active and not reasons:
            active.append(row.provider_id)

    return ProviderActivationReport(tuple(active), tuple(dict.fromkeys(blocked)), rows)


def offline_provider_activation() -> ProviderActivationReport:
    registry = ProviderRegistry()
    states = tuple(
        RuntimeProviderState(
            provider_id=row.provider_id,
            state=RuntimeFeedState.CODE_ONLY if row.adapter else RuntimeFeedState.BLOCKED,
            blockers=("RUNTIME_ACTIVATION_NOT_VERIFIED",),
        )
        for row in registry.all()
    )
    return build_activation_report(states, registry=registry)
