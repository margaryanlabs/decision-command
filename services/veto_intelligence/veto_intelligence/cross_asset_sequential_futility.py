from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

SequentialFutilityState = Literal["CONTINUE", "FUTILITY", "HARM", "NOT_APPLICABLE"]


@dataclass(frozen=True)
class SequentialFutilityEvidence:
    look_index: int
    total_planned_looks: int
    effect_bps: Decimal
    posterior_probability_material_edge: Decimal
    expected_downside_bps: Decimal
    reversal_probability: Decimal


@dataclass(frozen=True)
class SequentialFutilityDecision:
    state: SequentialFutilityState
    size_multiplier: Decimal
    terminate_experiment: bool
    reason: str


def assess_sequential_futility(
    evidence: SequentialFutilityEvidence,
    *,
    material_edge_bps: Decimal = Decimal("1.0"),
    futility_posterior_floor: Decimal = Decimal("0.15"),
    harm_downside_bps: Decimal = Decimal("-5.0"),
    harm_reversal_probability: Decimal = Decimal("0.55"),
) -> SequentialFutilityDecision:
    """Stop weak or harmful SHADOW experiments at scheduled sequential looks.

    Futility cannot be declared at the first look: at least two planned looks must have
    been observed so noisy early evidence is not used to kill a potentially valid policy.
    Harm is fail-fast and may terminate at any scheduled look.
    """
    if evidence.look_index <= 0 or evidence.total_planned_looks <= 0 or evidence.look_index > evidence.total_planned_looks:
        return SequentialFutilityDecision(
            "NOT_APPLICABLE", Decimal("0"), False,
            "sequential futility evidence does not correspond to a valid planned look",
        )

    if (
        evidence.expected_downside_bps <= harm_downside_bps
        or evidence.reversal_probability >= harm_reversal_probability
    ):
        return SequentialFutilityDecision(
            "HARM", Decimal("0"), True,
            "scheduled look crossed a harm boundary; terminate the SHADOW experiment immediately",
        )

    if evidence.look_index >= 2:
        clearly_immaterial = evidence.effect_bps < material_edge_bps
        posterior_futile = evidence.posterior_probability_material_edge <= futility_posterior_floor
        if clearly_immaterial and posterior_futile:
            return SequentialFutilityDecision(
                "FUTILITY", Decimal("0"), True,
                "material edge is unlikely after multiple scheduled looks; stop spending experiment budget",
            )

    return SequentialFutilityDecision(
        "CONTINUE", Decimal("1"), False,
        "no harm or futility boundary has been crossed at this scheduled look",
    )
