from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_slice_relapse_guard import SliceRelapseAssessment

RetirementState = Literal[
    "ACTIVE",
    "RETIRE_CANDIDATE",
    "RETIRED",
    "RESEARCH_ONLY",
    "REBORN_SHADOW",
]


@dataclass(frozen=True)
class ContextRetirementAssessment:
    state: RetirementState
    tombstoned: bool
    retired_lineage_id: str | None
    candidate_lineage_id: str | None
    required_fresh_samples: int
    required_holdout_windows: int
    size_multiplier: Decimal
    reason: str


def assess_context_retirement(
    relapse: SliceRelapseAssessment,
    *,
    recovery_failure_count: int,
    current_lineage_id: str,
    tombstoned_lineage_id: str | None = None,
    challenger_lineage_id: str | None = None,
    fresh_research_samples: int = 0,
    independent_holdout_windows: int = 0,
    posterior_alive: Decimal = Decimal("0"),
    holdout_passed: bool = False,
    research_approved: bool = False,
    retire_after_failures: int = 3,
    min_rebirth_samples: int = 100,
    min_rebirth_holdout_windows: int = 3,
    min_rebirth_posterior: Decimal = Decimal("0.90"),
) -> ContextRetirementAssessment:
    """Tombstone chronically failing context lineages and require a new research lineage to return.

    Ordinary recovery is intentionally incapable of clearing a tombstone. A retired context
    can only re-enter as a small SHADOW challenger when the candidate lineage differs from
    the retired lineage and passes fresh-sample, independent-holdout, posterior and explicit
    research-approval gates. Rebirth never restores the former allocation automatically.
    """
    recovery_failure_count = max(0, recovery_failure_count)
    retired_lineage = tombstoned_lineage_id

    # An existing tombstone dominates all ordinary relapse/recovery state.
    if retired_lineage is not None:
        if not challenger_lineage_id or challenger_lineage_id == retired_lineage:
            return ContextRetirementAssessment(
                "RETIRED", True, retired_lineage, challenger_lineage_id,
                min_rebirth_samples, min_rebirth_holdout_windows, Decimal("0"),
                "retired context cannot be reactivated by the same policy lineage or ordinary recovery",
            )

        evidence_ready = (
            fresh_research_samples >= min_rebirth_samples
            and independent_holdout_windows >= min_rebirth_holdout_windows
            and posterior_alive >= min_rebirth_posterior
            and holdout_passed
            and research_approved
        )
        if evidence_ready:
            return ContextRetirementAssessment(
                "REBORN_SHADOW", True, retired_lineage, challenger_lineage_id,
                min_rebirth_samples, min_rebirth_holdout_windows, Decimal("0.10"),
                "new independent challenger lineage passed fresh research and holdout gates; SHADOW rebirth only",
            )
        return ContextRetirementAssessment(
            "RESEARCH_ONLY", True, retired_lineage, challenger_lineage_id,
            min_rebirth_samples, min_rebirth_holdout_windows, Decimal("0"),
            "new challenger lineage exists but has not completed independent rebirth evidence",
        )

    if relapse.state == "CHRONIC" and recovery_failure_count >= retire_after_failures:
        return ContextRetirementAssessment(
            "RETIRED", True, current_lineage_id, None,
            min_rebirth_samples, min_rebirth_holdout_windows, Decimal("0"),
            "chronic context exceeded repeated recovery-failure limit; lineage permanently tombstoned",
        )

    if relapse.state == "CHRONIC" or recovery_failure_count >= max(1, retire_after_failures - 1):
        return ContextRetirementAssessment(
            "RETIRE_CANDIDATE", False, None, None,
            min_rebirth_samples, min_rebirth_holdout_windows, Decimal("0.05"),
            "context is near retirement threshold; only minimal SHADOW observation is allowed",
        )

    return ContextRetirementAssessment(
        "ACTIVE", False, None, None,
        min_rebirth_samples, min_rebirth_holdout_windows, Decimal("1"),
        "context remains eligible for ordinary reliability and recovery governance",
    )
