from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Iterable


READINESS_MANIFEST_VERSION = "readiness-manifest-v1"


class CapabilityStatus(StrEnum):
    IMPLEMENTED = "IMPLEMENTED"
    TESTED = "TESTED"
    INFRA_BLOCKED = "INFRA_BLOCKED"
    SANDBOX_REQUIRED = "SANDBOX_REQUIRED"
    PRODUCTION_READY = "PRODUCTION_READY"
    NOT_READY = "NOT_READY"


@dataclass(slots=True, frozen=True)
class CapabilityRecord:
    key: str
    domain: str
    status: CapabilityStatus
    required_for_live: bool
    evidence: tuple[str, ...] = ()
    blockers: tuple[str, ...] = ()


@dataclass(slots=True, frozen=True)
class ReadinessManifest:
    capabilities: tuple[CapabilityRecord, ...]
    live_blockers: tuple[str, ...]
    production_ready: bool
    version: str = READINESS_MANIFEST_VERSION


def build_readiness_manifest(
    capabilities: Iterable[CapabilityRecord],
) -> ReadinessManifest:
    rows = tuple(capabilities)
    if not rows:
        raise ValueError("at least one capability is required")
    if len({row.key for row in rows}) != len(rows):
        raise ValueError("capability keys must be unique")

    blockers: list[str] = []
    for row in rows:
        if not row.required_for_live:
            continue
        if row.status is not CapabilityStatus.PRODUCTION_READY:
            blockers.append(f"{row.key}:{row.status.value}")
        blockers.extend(f"{row.key}:{item}" for item in row.blockers)

    blockers = list(dict.fromkeys(blockers))
    return ReadinessManifest(rows, tuple(blockers), not blockers)


def default_offline_manifest() -> ReadinessManifest:
    rows = (
        CapabilityRecord("decision.core", "decision", CapabilityStatus.TESTED, True, ("deterministic structured decision contracts",)),
        CapabilityRecord("risk.capital_governor", "risk", CapabilityStatus.TESTED, True, ("NORMAL/REDUCED/HALTED",)),
        CapabilityRecord("proof.firewall", "proof", CapabilityStatus.TESTED, True, ("champion/challenger + decay + canary caps",)),
        CapabilityRecord("execution.paper", "execution", CapabilityStatus.TESTED, True, ("idempotent paper runner",)),
        CapabilityRecord("execution.shadow", "execution", CapabilityStatus.TESTED, True, ("depth-aware simulated fills",)),
        CapabilityRecord("execution.routing", "execution", CapabilityStatus.TESTED, True, ("cost/health/calibration/capacity routing",)),
        CapabilityRecord("execution.saga", "recovery", CapabilityStatus.TESTED, True, ("multi-venue partial-fill recovery",)),
        CapabilityRecord("execution.audit", "governance", CapabilityStatus.TESTED, True, ("hash-chained audit contract",)),
        CapabilityRecord("recovery.drills", "recovery", CapabilityStatus.TESTED, True, ("mandatory offline drill suite",)),
        CapabilityRecord("runtime.preflight", "runtime", CapabilityStatus.TESTED, True, ("manifest + drills + kill switch + audit chain",)),
        CapabilityRecord("providers.activation", "data", CapabilityStatus.TESTED, True, ("runtime activation distinct from static catalog",)),
        CapabilityRecord("environment.contract", "security", CapabilityStatus.TESTED, True, ("tier requirements + browser-secret rejection",)),
        CapabilityRecord("promotion.authority", "governance", CapabilityStatus.TESTED, True, ("single-stage promotion + operator/provider gating",)),
        CapabilityRecord("storage.execution_ledger", "storage", CapabilityStatus.INFRA_BLOCKED, True, blockers=("SUPABASE_NOT_PROVISIONED",)),
        CapabilityRecord("storage.market_history", "storage", CapabilityStatus.INFRA_BLOCKED, True, blockers=("CLICKHOUSE_NOT_PROVISIONED",)),
        CapabilityRecord("runtime.persistent_worker", "runtime", CapabilityStatus.INFRA_BLOCKED, True, blockers=("PERSISTENT_WORKER_NOT_PROVISIONED",)),
        CapabilityRecord("venue.bybit_private", "venue", CapabilityStatus.SANDBOX_REQUIRED, True, ("REST/private WS protocol contracts implemented",), ("SANDBOX_RECOVERY_DRILL_REQUIRED",)),
        CapabilityRecord("secrets.managed_vault", "security", CapabilityStatus.INFRA_BLOCKED, True, blockers=("MANAGED_SECRET_STORE_NOT_ACTIVE",)),
        CapabilityRecord("execution.live_canary", "execution", CapabilityStatus.SANDBOX_REQUIRED, True, blockers=("PAPER_SHADOW_EVIDENCE_REQUIRED", "OPERATOR_APPROVAL_REQUIRED")),
    )
    return build_readiness_manifest(rows)
