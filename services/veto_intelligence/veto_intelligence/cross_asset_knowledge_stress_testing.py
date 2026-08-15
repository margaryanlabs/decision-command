from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

StressType = Literal["ROOT_REFUTED", "PROVIDER_LOSS", "PROPAGATION_BREAK", "MULTI_ROOT_FAILURE"]
StressVerdict = Literal["RESILIENT", "FRAGILE", "SYSTEMIC_FAILURE"]


@dataclass(frozen=True)
class KnowledgeDependency:
    source_hypothesis_id: str
    target_hypothesis_id: str


@dataclass(frozen=True)
class StrategyKnowledgeExposure:
    strategy_id: str
    required_hypotheses: tuple[str, ...]
    risk_weight: Decimal


@dataclass(frozen=True)
class KnowledgeStressScenario:
    scenario_id: str
    stress_type: StressType
    failed_hypotheses: tuple[str, ...]
    failed_provider_groups: tuple[str, ...] = ()
    failed_propagation_groups: tuple[str, ...] = ()


@dataclass(frozen=True)
class KnowledgeStressAssessment:
    scenario_id: str
    verdict: StressVerdict
    directly_failed_hypotheses: tuple[str, ...]
    affected_hypotheses: tuple[str, ...]
    disabled_strategies: tuple[str, ...]
    strategy_disable_fraction: Decimal
    lost_risk_weight: Decimal
    lost_risk_fraction: Decimal
    reason: str


def _descendants(failed: set[str], dependencies: Sequence[KnowledgeDependency]) -> set[str]:
    graph: dict[str, set[str]] = {}
    for edge in dependencies:
        graph.setdefault(edge.source_hypothesis_id, set()).add(edge.target_hypothesis_id)
    affected = set(failed)
    frontier = list(failed)
    while frontier:
        node = frontier.pop()
        for nxt in graph.get(node, ()):
            if nxt not in affected:
                affected.add(nxt)
                frontier.append(nxt)
    return affected


def assess_knowledge_stress(
    scenario: KnowledgeStressScenario,
    dependencies: Sequence[KnowledgeDependency],
    strategy_exposures: Sequence[StrategyKnowledgeExposure],
    *,
    provider_to_hypotheses: dict[str, set[str]] | None = None,
    propagation_to_hypotheses: dict[str, set[str]] | None = None,
    fragile_strategy_fraction: Decimal = Decimal("0.20"),
    systemic_strategy_fraction: Decimal = Decimal("0.40"),
    fragile_risk_fraction: Decimal = Decimal("0.25"),
    systemic_risk_fraction: Decimal = Decimal("0.50"),
) -> KnowledgeStressAssessment:
    provider_to_hypotheses = provider_to_hypotheses or {}
    propagation_to_hypotheses = propagation_to_hypotheses or {}

    failed = set(scenario.failed_hypotheses)
    for group in scenario.failed_provider_groups:
        failed.update(provider_to_hypotheses.get(group, set()))
    for group in scenario.failed_propagation_groups:
        failed.update(propagation_to_hypotheses.get(group, set()))

    affected = _descendants(failed, dependencies)
    exposures_by_id: dict[str, StrategyKnowledgeExposure] = {}
    duplicate_strategy_ids: set[str] = set()
    for exp in strategy_exposures:
        if exp.strategy_id in exposures_by_id:
            duplicate_strategy_ids.add(exp.strategy_id)
        else:
            exposures_by_id[exp.strategy_id] = exp

    if duplicate_strategy_ids:
        return KnowledgeStressAssessment(
            scenario.scenario_id,
            "SYSTEMIC_FAILURE",
            tuple(sorted(failed)),
            tuple(sorted(affected)),
            tuple(sorted(duplicate_strategy_ids)),
            Decimal("1"),
            Decimal("1"),
            Decimal("1"),
            "duplicate strategy exposure ids make blast-radius accounting unsafe",
        )

    total_strategies = len(exposures_by_id)
    total_risk = sum((max(Decimal("0"), Decimal(e.risk_weight)) for e in exposures_by_id.values()), Decimal("0"))
    disabled: list[str] = []
    lost_risk = Decimal("0")
    for exp in exposures_by_id.values():
        if set(exp.required_hypotheses) & affected:
            disabled.append(exp.strategy_id)
            lost_risk += max(Decimal("0"), Decimal(exp.risk_weight))

    strategy_fraction = Decimal("0") if total_strategies == 0 else Decimal(len(disabled)) / Decimal(total_strategies)
    risk_fraction = Decimal("0") if total_risk <= 0 else lost_risk / total_risk

    if strategy_fraction >= systemic_strategy_fraction or risk_fraction >= systemic_risk_fraction:
        verdict: StressVerdict = "SYSTEMIC_FAILURE"
    elif strategy_fraction >= fragile_strategy_fraction or risk_fraction >= fragile_risk_fraction:
        verdict = "FRAGILE"
    else:
        verdict = "RESILIENT"

    return KnowledgeStressAssessment(
        scenario.scenario_id,
        verdict,
        tuple(sorted(failed)),
        tuple(sorted(affected)),
        tuple(sorted(disabled)),
        strategy_fraction,
        lost_risk,
        risk_fraction,
        f"stress disables {len(disabled)}/{total_strategies} strategies and {risk_fraction:.4f} of registered risk weight",
    )
