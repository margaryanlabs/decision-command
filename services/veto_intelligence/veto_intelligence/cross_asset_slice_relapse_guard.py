from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

RelapseState = Literal["NONE", "WATCH", "RELAPSED", "CHRONIC"]


@dataclass(frozen=True)
class SliceRelapseAssessment:
    state: RelapseState
    relapse_count: int
    posterior_floor: Decimal
    required_recovery_samples: int
    size_multiplier: Decimal
    reason: str


def assess_slice_relapse(
    *,
    relapse_count: int,
    current_posterior_alive: Decimal,
    p50_retention: Decimal,
    reversal_probability: Decimal,
) -> SliceRelapseAssessment:
    """Escalate repeated post-recovery deterioration instead of treating every decay as first-time."""
    relapse_count = max(0, relapse_count)
    posterior_floor = min(Decimal("0.90"), Decimal("0.60") + Decimal(relapse_count) * Decimal("0.08"))
    required_samples = min(120, 40 + relapse_count * 20)

    severe = (
        p50_retention <= Decimal("0.35")
        or reversal_probability >= Decimal("0.40")
        or current_posterior_alive < posterior_floor - Decimal("0.20")
    )
    weak = (
        p50_retention < Decimal("0.65")
        or reversal_probability >= Decimal("0.25")
        or current_posterior_alive < posterior_floor
    )

    if relapse_count >= 2 and severe:
        return SliceRelapseAssessment(
            "CHRONIC", relapse_count, posterior_floor, required_samples, Decimal("0"),
            "repeated post-recovery failure is chronic; slice returns to hard quarantine",
        )
    if severe:
        return SliceRelapseAssessment(
            "RELAPSED", relapse_count, posterior_floor, required_samples, Decimal("0"),
            "post-recovery slice materially deteriorated and is re-quarantined",
        )
    if weak:
        return SliceRelapseAssessment(
            "WATCH", relapse_count, posterior_floor, required_samples, Decimal("0.10"),
            "post-recovery slice is weakening; only minimal SHADOW observation remains",
        )
    return SliceRelapseAssessment(
        "NONE", relapse_count, posterior_floor, required_samples, Decimal("1"),
        "no material post-recovery relapse detected",
    )
