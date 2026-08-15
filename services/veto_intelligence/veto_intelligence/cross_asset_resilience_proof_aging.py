from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Literal, Sequence

ProofState = Literal["FRESH", "AGING", "STALE", "INVALIDATED", "INSUFFICIENT"]


@dataclass(frozen=True)
class ArchitectureSnapshot:
    snapshot_id: str
    provider_topology_hash: str
    strategy_universe_hash: str
    dependency_graph_hash: str
    context_schema_hash: str
    total_risk_weight: Decimal
    captured_at: datetime


@dataclass(frozen=True)
class ResilienceProofRecord:
    proof_id: str
    architecture_snapshot: ArchitectureSnapshot
    proved_at: datetime
    required_refresh_hours: int
    max_risk_weight_growth: Decimal = Decimal("0.15")


@dataclass(frozen=True)
class ProofAgingAssessment:
    proof_id: str
    state: ProofState
    age_hours: Decimal
    risk_weight_growth: Decimal
    invalidation_reasons: tuple[str, ...]
    max_size_multiplier: Decimal


def _hours(delta: timedelta) -> Decimal:
    return Decimal(str(delta.total_seconds() / 3600.0))


def assess_resilience_proof_aging(
    proof: ResilienceProofRecord,
    current: ArchitectureSnapshot,
    *,
    now: datetime | None = None,
    context_drifted: bool = False,
) -> ProofAgingAssessment:
    """Invalidate old resilience proofs when the architecture they proved has materially changed."""
    now = now or datetime.now(timezone.utc)
    if proof.required_refresh_hours <= 0:
        return ProofAgingAssessment(proof.proof_id, "INSUFFICIENT", Decimal("0"), Decimal("0"), ("invalid refresh interval",), Decimal("0"))

    base = proof.architecture_snapshot
    reasons: list[str] = []
    if current.provider_topology_hash != base.provider_topology_hash:
        reasons.append("provider topology changed")
    if current.strategy_universe_hash != base.strategy_universe_hash:
        reasons.append("strategy universe changed")
    if current.dependency_graph_hash != base.dependency_graph_hash:
        reasons.append("knowledge dependency graph changed")
    if current.context_schema_hash != base.context_schema_hash:
        reasons.append("context schema changed")
    if context_drifted:
        reasons.append("context drift detected")

    denominator = base.total_risk_weight if base.total_risk_weight > 0 else Decimal("0")
    if denominator <= 0:
        return ProofAgingAssessment(proof.proof_id, "INSUFFICIENT", Decimal("0"), Decimal("0"), ("baseline risk weight unavailable",), Decimal("0"))
    growth = (current.total_risk_weight - base.total_risk_weight) / denominator
    if growth > proof.max_risk_weight_growth:
        reasons.append("risk-weight exposure grew beyond proved architecture")

    age = _hours(now - proof.proved_at)
    if reasons:
        return ProofAgingAssessment(proof.proof_id, "INVALIDATED", age, growth, tuple(reasons), Decimal("0"))

    refresh = Decimal(proof.required_refresh_hours)
    if age >= refresh:
        return ProofAgingAssessment(proof.proof_id, "STALE", age, growth, ("resilience proof exceeded refresh horizon",), Decimal("0"))
    if age >= refresh * Decimal("0.75"):
        return ProofAgingAssessment(proof.proof_id, "AGING", age, growth, ("resilience proof approaching refresh horizon",), Decimal("0.25"))
    return ProofAgingAssessment(proof.proof_id, "FRESH", age, growth, (), Decimal("1"))


@dataclass(frozen=True)
class ContinuousValidationDecision:
    action: Literal["KEEP", "REDUCE", "RESTRESS", "BLOCK"]
    size_multiplier: Decimal
    reasons: tuple[str, ...]


def continuous_validation_gate(
    assessments: Sequence[ProofAgingAssessment],
    upstream_size_multiplier: Decimal,
) -> ContinuousValidationDecision:
    if not assessments:
        return ContinuousValidationDecision("BLOCK", Decimal("0"), ("no resilience proof aging assessments",))
    upstream = max(Decimal("0"), min(Decimal("1"), Decimal(upstream_size_multiplier)))
    states = {a.state for a in assessments}
    if "INVALIDATED" in states or "INSUFFICIENT" in states:
        reasons = tuple(r for a in assessments for r in a.invalidation_reasons)
        return ContinuousValidationDecision("BLOCK", Decimal("0"), reasons or ("resilience proof invalidated",))
    if "STALE" in states:
        return ContinuousValidationDecision("RESTRESS", Decimal("0"), ("resilience proof stale; repeat required systemic stress set",))
    if "AGING" in states:
        cap = min(upstream, min(a.max_size_multiplier for a in assessments))
        return ContinuousValidationDecision("REDUCE", cap, ("resilience proof aging; reduce until refresh",))
    return ContinuousValidationDecision("KEEP", upstream, ("resilience proof remains architecture-consistent and fresh",))
