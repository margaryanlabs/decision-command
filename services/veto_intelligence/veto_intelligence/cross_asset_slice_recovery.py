from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_residual_distribution import ResidualMoveDistribution

RecoveryState = Literal["QUARANTINED", "WATCH", "RECOVERING", "RESTORED", "INSUFFICIENT"]


@dataclass(frozen=True)
class SliceRecoveryAssessment:
    state: RecoveryState
    posterior_alive: Decimal
    fresh_sample_size: int
    holdout_passed: bool
    size_multiplier: Decimal
    reason: str


def assess_slice_recovery(
    baseline: ResidualMoveDistribution,
    fresh: ResidualMoveDistribution,
    *,
    posterior_alive: Decimal,
    holdout_passed: bool,
    min_fresh_samples_watch: int = 20,
    min_fresh_samples_restore: int = 40,
    watch_posterior: Decimal = Decimal("0.60"),
    restore_posterior: Decimal = Decimal("0.80"),
    min_p50_retention_restore: Decimal = Decimal("0.70"),
    max_reversal_restore: Decimal = Decimal("0.25"),
) -> SliceRecoveryAssessment:
    """Require fresh exact-slice evidence before a decayed context can regain SHADOW risk.

    A few positive observations are intentionally insufficient. Recovery requires both
    fresh sample depth and posterior improvement; full restoration additionally requires
    an independent holdout pass and material recovery versus the historical baseline.
    """
    if baseline.sample_size <= 0 or fresh.sample_size < min_fresh_samples_watch:
        return SliceRecoveryAssessment(
            "INSUFFICIENT", posterior_alive, fresh.sample_size, holdout_passed, Decimal("0"),
            "fresh exact-slice evidence is insufficient for recovery assessment",
        )

    p50_retention = (
        fresh.p50_bps / baseline.p50_bps if baseline.p50_bps > 0 else Decimal("0")
    )

    if posterior_alive < watch_posterior or fresh.p50_bps <= 0:
        return SliceRecoveryAssessment(
            "QUARANTINED", posterior_alive, fresh.sample_size, holdout_passed, Decimal("0"),
            "slice edge has not recovered enough to leave quarantine",
        )

    if fresh.sample_size < min_fresh_samples_restore:
        return SliceRecoveryAssessment(
            "WATCH", posterior_alive, fresh.sample_size, holdout_passed, Decimal("0.10"),
            "posterior improved but fresh exact-slice sample is still too small for restoration",
        )

    if (
        posterior_alive < restore_posterior
        or p50_retention < min_p50_retention_restore
        or fresh.reversal_probability > max_reversal_restore
    ):
        return SliceRecoveryAssessment(
            "RECOVERING", posterior_alive, fresh.sample_size, holdout_passed, Decimal("0.25"),
            "fresh slice improved but has not recovered enough quality for full restoration",
        )

    if not holdout_passed:
        return SliceRecoveryAssessment(
            "RECOVERING", posterior_alive, fresh.sample_size, holdout_passed, Decimal("0.25"),
            "fresh evidence is strong but independent holdout revalidation has not passed",
        )

    return SliceRecoveryAssessment(
        "RESTORED", posterior_alive, fresh.sample_size, holdout_passed, Decimal("1"),
        "fresh exact-slice evidence, posterior recovery, and holdout revalidation all passed",
    )
