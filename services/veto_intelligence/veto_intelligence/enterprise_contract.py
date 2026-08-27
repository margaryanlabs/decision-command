from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping, Sequence


CONTRACT_VERSION = "enterprise-contract-v1"


@dataclass(frozen=True, slots=True)
class ContractScope:
    users: int
    accounts: int
    assets: int
    modules: tuple[str, ...]
    api_requests_per_minute: int
    support_tier: str
    audit_rights: bool


@dataclass(frozen=True, slots=True)
class SlaProfile:
    availability_pct: float
    decision_latency_ms_p95: int
    data_freshness_seconds_p95: int
    support_response_minutes: int


@dataclass(frozen=True, slots=True)
class EntitlementDecision:
    contract_state: str
    allowed_modules: tuple[str, ...]
    max_users: int
    max_accounts: int
    max_assets: int
    api_requests_per_minute: int
    live_execution_allowed: bool
    audit_rights: bool
    support_tier: str
    sla: SlaProfile
    reasons: tuple[str, ...]
    version: str = CONTRACT_VERSION


MODULES = {
    "decision_firewall",
    "financial_intelligence",
    "personal_edge",
    "fund_intelligence",
    "capital_allocation",
    "execution_intelligence",
    "proof_of_edge",
    "due_diligence",
    "pilot_outcomes",
}


def default_sla(tier: str) -> SlaProfile:
    tier=tier.upper()
    if tier == "ENTERPRISE_PLUS":
        return SlaProfile(99.95, 500, 15, 30)
    if tier == "ENTERPRISE":
        return SlaProfile(99.9, 750, 30, 60)
    return SlaProfile(99.5, 1200, 60, 240)


def build_entitlements(
    scope: ContractScope,
    *,
    contract_signed: bool,
    security_review_passed: bool,
    data_rights_verified: bool,
    live_execution_requested: bool=False,
) -> EntitlementDecision:
    reasons:list[str]=[]
    requested=tuple(sorted(set(scope.modules)))
    unknown=tuple(sorted(set(requested)-MODULES))
    if unknown:
        reasons.append("unknown_modules:"+",".join(unknown))
    allowed=tuple(m for m in requested if m in MODULES)
    state="ACTIVE"
    if not contract_signed:
        state="PENDING_CONTRACT"; reasons.append("contract_not_signed")
    if not security_review_passed:
        state="PENDING_SECURITY"; reasons.append("security_review_not_passed")
    if not data_rights_verified:
        state="PENDING_DATA_RIGHTS"; reasons.append("data_rights_not_verified")
    live_execution=False
    if live_execution_requested:
        reasons.append("live_execution_requires_separate_execution_agreement")
    return EntitlementDecision(
        contract_state=state,
        allowed_modules=allowed,
        max_users=max(1,scope.users),
        max_accounts=max(1,scope.accounts),
        max_assets=max(1,scope.assets),
        api_requests_per_minute=max(1,scope.api_requests_per_minute),
        live_execution_allowed=live_execution,
        audit_rights=bool(scope.audit_rights),
        support_tier=scope.support_tier.upper(),
        sla=default_sla(scope.support_tier),
        reasons=tuple(reasons),
    )
