from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

RecoveryDecision = Literal["QUARANTINE", "REDUCE", "ALLOW"]


@dataclass(frozen=True)
class SequentialRecoveryAssessment:
    decision: RecoveryDecision
    allocation_cap: Decimal
    posterior_alive: Decimal
    fresh_observations: int
    holdout_passed: bool
    reason: str


def assess_sequential_recovery(
    *,
    posterior_alive: Decimal,
    fresh_observations: int,
    holdout_passed: bool,
    min_fresh_observations: int = 40,
    reduce_posterior: Decimal = Decimal("0.60"),
    allow_posterior: Decimal = Decimal("0.80"),
) -> SequentialRecoveryAssessment:
    """Require sustained posterior recovery plus fresh holdout before restoring SHADOW allocation."""
    if posterior_alive < reduce_posterior:
        return SequentialRecoveryAssessment("QUARANTINE", Decimal("0"), posterior_alive, fresh_observations, holdout_passed, "posterior has not recovered enough")
    if fresh_observations < min_fresh_observations:
        return SequentialRecoveryAssessment("REDUCE", Decimal("0.10"), posterior_alive, fresh_observations, holdout_passed, "posterior recovered but fresh sample is still too small")
    if not holdout_passed:
        return SequentialRecoveryAssessment("REDUCE", Decimal("0.10"), posterior_alive, fresh_observations, holdout_passed, "fresh holdout has not revalidated the policy")
    if posterior_alive < allow_posterior:
        return SequentialRecoveryAssessment("REDUCE", Decimal("0.25"), posterior_alive, fresh_observations, holdout_passed, "policy is improving but posterior is not strong enough for full SHADOW allocation")
    return SequentialRecoveryAssessment("ALLOW", Decimal("1"), posterior_alive, fresh_observations, holdout_passed, "posterior and fresh holdout both support recovery")
