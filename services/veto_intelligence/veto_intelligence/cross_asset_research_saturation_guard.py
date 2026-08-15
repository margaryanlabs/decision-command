from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

SaturationState = Literal["CONTINUE", "REDUCE", "SATURATED", "INSUFFICIENT"]


@dataclass(frozen=True)
class ResearchSaturationEvidence:
    experiment_id: str
    current_entropy: Decimal
    expected_entropy_after_next_block: Decimal
    expected_next_block_episodes: int
    current_posterior_superiority: Decimal
    decision_threshold_distance: Decimal
    current_allocation_multiplier: Decimal


@dataclass(frozen=True)
class ResearchSaturationDecision:
    experiment_id: str
    state: SaturationState
    marginal_information_gain: Decimal
    output_multiplier: Decimal
    release_multiplier: Decimal
    reason: str


def assess_research_saturation(
    evidence: ResearchSaturationEvidence,
    *,
    min_material_gain: Decimal = Decimal("0.05"),
    reduce_gain: Decimal = Decimal("0.10"),
) -> ResearchSaturationDecision:
    """Stop spending SHADOW capital when another data block has little decision value."""
    current = max(Decimal("0"), Decimal(evidence.current_entropy))
    future = max(Decimal("0"), Decimal(evidence.expected_entropy_after_next_block))
    allocation = max(Decimal("0"), Decimal(evidence.current_allocation_multiplier))
    if current <= 0 or evidence.expected_next_block_episodes <= 0:
        return ResearchSaturationDecision(
            evidence.experiment_id, "INSUFFICIENT", Decimal("0"), Decimal("0"), allocation,
            "saturation evidence is incomplete; research allocation fails closed",
        )

    marginal_gain = max(Decimal("0"), (current - future) / current)
    threshold_distance = abs(Decimal(evidence.decision_threshold_distance))
    posterior = Decimal(evidence.current_posterior_superiority)

    # If the decision is already effectively resolved and another block adds little information,
    # release the capital instead of collecting redundant evidence forever.
    resolved = posterior >= Decimal("0.97") or threshold_distance >= Decimal("0.20")
    if marginal_gain < Decimal(min_material_gain) and resolved:
        return ResearchSaturationDecision(
            evidence.experiment_id, "SATURATED", marginal_gain, Decimal("0"), allocation,
            "decision is already resolved and the next research block has negligible value of information",
        )

    if marginal_gain < Decimal(reduce_gain):
        output = min(allocation, allocation * Decimal("0.50"))
        return ResearchSaturationDecision(
            evidence.experiment_id, "REDUCE", marginal_gain, output, allocation - output,
            "marginal value of another research block is declining; release half of SHADOW allocation",
        )

    return ResearchSaturationDecision(
        evidence.experiment_id, "CONTINUE", marginal_gain, allocation, Decimal("0"),
        "next research block still provides material expected information gain",
    )
