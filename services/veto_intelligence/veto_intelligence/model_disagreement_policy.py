from __future__ import annotations

from dataclasses import dataclass

from .multimodel_pipeline import MultimodelPipelineResult


@dataclass(frozen=True, slots=True)
class DisagreementPolicyEvidence:
    review_required: bool
    penalty_score: float
    reason_codes: tuple[str, ...]
    grants_decision_authority: bool = False
    grants_risk_authority: bool = False
    grants_execution_authority: bool = False


def derive_disagreement_policy_evidence(
    result: MultimodelPipelineResult,
    *,
    maximum_penalty: float = 25.0,
) -> DisagreementPolicyEvidence:
    """Translate disagreement into a bounded advisory penalty for existing logic.

    This is intentionally not wired to Admission weights automatically. Consumers
    may display/audit the suggested penalty or evaluate it in a shadow challenger.
    """
    if not 0.0 <= maximum_penalty <= 100.0:
        raise ValueError("maximum_penalty must be within 0..100")
    penalty = min(maximum_penalty, maximum_penalty * result.disagreement.disagreement_score / 100.0)
    if result.council is not None and result.council.state.value == "RISK_BLOCK":
        penalty = maximum_penalty
    return DisagreementPolicyEvidence(
        review_required=result.review_required,
        penalty_score=round(penalty, 6),
        reason_codes=result.reason_codes,
    )
