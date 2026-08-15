from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_knowledge_stress_testing import KnowledgeStressAssessment

ResilienceState = Literal["PASS", "WATCH", "FAIL", "INSUFFICIENT"]


@dataclass(frozen=True)
class KnowledgeResilienceDecision:
    state: ResilienceState
    size_multiplier: Decimal
    failed_scenarios: tuple[str, ...]
    fragile_scenarios: tuple[str, ...]
    missing_scenarios: tuple[str, ...]
    reason: str


def evaluate_knowledge_resilience(
    assessments: Sequence[KnowledgeStressAssessment],
    required_scenario_ids: Sequence[str],
    *,
    upstream_size_multiplier: Decimal = Decimal("1"),
) -> KnowledgeResilienceDecision:
    upstream = max(Decimal("0"), min(Decimal("1"), Decimal(upstream_size_multiplier)))
    by_id: dict[str, KnowledgeStressAssessment] = {}
    duplicates: set[str] = set()
    for assessment in assessments:
        if assessment.scenario_id in by_id:
            duplicates.add(assessment.scenario_id)
        else:
            by_id[assessment.scenario_id] = assessment
    if duplicates:
        return KnowledgeResilienceDecision("FAIL", Decimal("0"), tuple(sorted(duplicates)), (), (), "duplicate stress scenarios make resilience evidence ambiguous")

    required = tuple(dict.fromkeys(required_scenario_ids))
    missing = tuple(sorted(s for s in required if s not in by_id))
    if missing:
        return KnowledgeResilienceDecision("INSUFFICIENT", Decimal("0"), (), (), missing, "required systemic stress scenarios have not been evaluated")

    failed = tuple(sorted(s for s in required if by_id[s].verdict == "SYSTEMIC_FAILURE"))
    fragile = tuple(sorted(s for s in required if by_id[s].verdict == "FRAGILE"))
    if failed:
        return KnowledgeResilienceDecision("FAIL", Decimal("0"), failed, fragile, (), "at least one required stress scenario produces systemic failure")
    if fragile:
        return KnowledgeResilienceDecision("WATCH", min(upstream, Decimal("0.025")), (), fragile, (), "required stress set is not yet fully resilient")
    return KnowledgeResilienceDecision("PASS", upstream, (), (), (), "all required systemic stress scenarios are resilient")
