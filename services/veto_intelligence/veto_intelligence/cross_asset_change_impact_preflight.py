from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ChangeKind = Literal[
    "ADD_PROVIDER",
    "REMOVE_PROVIDER",
    "ADD_STRATEGY",
    "REMOVE_STRATEGY",
    "DEPENDENCY_GRAPH_CHANGE",
    "CONTEXT_SCHEMA_CHANGE",
    "RISK_ENVELOPE_CHANGE",
]
PreflightDecision = Literal["ALLOW", "SHADOW_VALIDATE", "RESTRESS_REQUIRED", "BLOCK"]


@dataclass(frozen=True)
class ArchitectureSnapshot:
    snapshot_id: str
    provider_topology_hash: str
    strategy_universe_hash: str
    dependency_graph_hash: str
    context_schema_hash: str
    total_risk_weight: Decimal
    proof_id: str | None


@dataclass(frozen=True)
class ProposedArchitectureChange:
    change_id: str
    kind: ChangeKind
    description: str
    projected_provider_topology_hash: str
    projected_strategy_universe_hash: str
    projected_dependency_graph_hash: str
    projected_context_schema_hash: str
    projected_total_risk_weight: Decimal
    touches_systemic_knowledge: bool = False
    introduces_unvalidated_provider: bool = False
    introduces_unvalidated_strategy: bool = False


@dataclass(frozen=True)
class ChangeImpactPreflight:
    change_id: str
    decision: PreflightDecision
    invalidates_existing_proof: bool
    required_stress_scenarios: tuple[str, ...]
    required_shadow_validations: tuple[str, ...]
    projected_risk_growth: Decimal
    reason: str


def assess_change_impact(
    current: ArchitectureSnapshot,
    change: ProposedArchitectureChange,
    *,
    max_unvalidated_risk_growth: Decimal = Decimal("0.10"),
) -> ChangeImpactPreflight:
    if not change.change_id:
        return ChangeImpactPreflight("", "BLOCK", True, (), (), Decimal("0"), "missing change id")

    base_risk = max(Decimal("0"), Decimal(current.total_risk_weight))
    projected = max(Decimal("0"), Decimal(change.projected_total_risk_weight))
    growth = Decimal("0") if base_risk == 0 else max(Decimal("0"), (projected - base_risk) / base_risk)

    topology_changed = change.projected_provider_topology_hash != current.provider_topology_hash
    strategy_changed = change.projected_strategy_universe_hash != current.strategy_universe_hash
    dependency_changed = change.projected_dependency_graph_hash != current.dependency_graph_hash
    context_changed = change.projected_context_schema_hash != current.context_schema_hash
    risk_changed = projected != base_risk
    invalidates = topology_changed or strategy_changed or dependency_changed or context_changed or risk_changed

    stress: list[str] = []
    shadow: list[str] = []

    if topology_changed:
        stress.append("PROVIDER_LOSS")
    if strategy_changed:
        stress.append("MULTI_ROOT_FAILURE")
    if dependency_changed:
        stress.extend(["ROOT_REFUTED", "PROPAGATION_BREAK"])
    if context_changed:
        stress.append("CONTEXT_DRIFT")
    if risk_changed:
        stress.append("RISK_ENVELOPE_GROWTH")

    if change.introduces_unvalidated_provider:
        shadow.append("PROVIDER_SHADOW_VALIDATION")
    if change.introduces_unvalidated_strategy:
        shadow.append("STRATEGY_SHADOW_VALIDATION")
    if change.touches_systemic_knowledge:
        shadow.append("SYSTEMIC_KNOWLEDGE_REVALIDATION")

    stress = sorted(set(stress))
    shadow = sorted(set(shadow))

    if growth > Decimal(max_unvalidated_risk_growth):
        return ChangeImpactPreflight(
            change.change_id,
            "BLOCK",
            True,
            tuple(stress or ["RISK_ENVELOPE_GROWTH"]),
            tuple(shadow),
            growth,
            "projected risk growth exceeds preflight allowance",
        )

    if not invalidates and not shadow:
        return ChangeImpactPreflight(
            change.change_id,
            "ALLOW",
            False,
            (),
            (),
            growth,
            "change preserves proved architecture snapshot",
        )

    if shadow:
        return ChangeImpactPreflight(
            change.change_id,
            "SHADOW_VALIDATE",
            invalidates,
            tuple(stress),
            tuple(shadow),
            growth,
            "change introduces unvalidated behavior and must pass bounded SHADOW validation before architecture mutation",
        )

    return ChangeImpactPreflight(
        change.change_id,
        "RESTRESS_REQUIRED",
        invalidates,
        tuple(stress),
        (),
        growth,
        "change invalidates one or more resilience proof dimensions and requires pre-change stress validation",
    )
