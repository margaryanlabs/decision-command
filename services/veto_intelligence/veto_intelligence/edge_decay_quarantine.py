from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .edge_decay_detector import EdgeDecayAssessment

Decision = Literal["ALLOW", "REDUCE", "QUARANTINE"]


@dataclass(frozen=True)
class EdgeDecayGate:
    decision: Decision
    allocation_cap: Decimal
    reason: str


def gate_policy_on_edge_decay(
    assessment: EdgeDecayAssessment,
    *,
    fresh_shadow_samples: int = 0,
    recovery_samples_required: int = 100,
) -> EdgeDecayGate:
    """Translate concept-drift evidence into a monotonic SHADOW safety action."""
    if assessment.state == "DECAYED":
        return EdgeDecayGate("QUARANTINE", Decimal("0"), "concept drift detected; policy must be revalidated in SHADOW")
    if assessment.state == "WATCH":
        return EdgeDecayGate("REDUCE", Decimal("0.10"), "edge weakened or evidence is insufficient; cap SHADOW exploration")
    if fresh_shadow_samples < recovery_samples_required:
        return EdgeDecayGate("REDUCE", Decimal("0.25"), "edge appears stable but fresh post-drift recovery sample is incomplete")
    return EdgeDecayGate("ALLOW", Decimal("1"), "edge stable with sufficient fresh SHADOW recovery evidence")
