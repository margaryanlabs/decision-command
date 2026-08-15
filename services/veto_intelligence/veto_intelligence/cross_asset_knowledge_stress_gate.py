from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_knowledge_stress_testing import KnowledgeStressAssessment

StressAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class KnowledgeStressAdmission:
    action: StressAction
    size_multiplier: Decimal
    reason: str


def apply_knowledge_stress_gate(
    assessment: KnowledgeStressAssessment,
    upstream_size_multiplier: Decimal,
) -> KnowledgeStressAdmission:
    upstream = max(Decimal("0"), min(Decimal("1"), Decimal(upstream_size_multiplier)))
    if assessment.verdict == "SYSTEMIC_FAILURE":
        return KnowledgeStressAdmission("NO_TRADE", Decimal("0"), "systemic knowledge stress failure blocks capital admission")
    if assessment.verdict == "FRAGILE":
        cap = min(upstream, Decimal("0.025"))
        return KnowledgeStressAdmission("REDUCE", cap, "fragile knowledge architecture limited to tiny SHADOW research")
    return KnowledgeStressAdmission("ALLOW", upstream, "knowledge architecture passes configured stress scenario")
