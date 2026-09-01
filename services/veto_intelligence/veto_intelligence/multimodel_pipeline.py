from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from .adversarial_council import CouncilAssessment, CouncilOpinion, assess_adversarial_council
from .multimodel_evidence import DisagreementAssessment, ModelEvidence, assess_multimodel_disagreement

MULTIMODEL_PIPELINE_VERSION = "multimodel-pipeline-v1"


@dataclass(frozen=True, slots=True)
class MultimodelPipelineResult:
    disagreement: DisagreementAssessment
    council: CouncilAssessment | None
    review_required: bool
    reason_codes: tuple[str, ...]
    grants_decision_authority: bool = False
    grants_risk_authority: bool = False
    grants_execution_authority: bool = False
    methodology_version: str = MULTIMODEL_PIPELINE_VERSION


def evaluate_multimodel_pipeline(
    evidence: Sequence[ModelEvidence],
    *,
    council_opinions: Sequence[CouncilOpinion] = (),
    required_providers: Sequence[str] = ("VETO_CORE",),
    high_disagreement_threshold: float = 50.0,
) -> MultimodelPipelineResult:
    """Combine specialized model evidence into a bounded VETO review artifact.

    `review_required` is intentionally not an ENTER/EXIT/VETO command. The existing
    VETO Decision Engine remains the only place where decision semantics are formed;
    portfolio/risk/execution layers remain independent downstream gates.
    """
    if not 0.0 <= high_disagreement_threshold <= 100.0:
        raise ValueError("high_disagreement_threshold must be within 0..100")

    disagreement = assess_multimodel_disagreement(
        evidence,
        required_providers=required_providers,
    )
    council = assess_adversarial_council(council_opinions) if council_opinions else None

    reasons: list[str] = list(disagreement.reason_codes)
    review_required = disagreement.disagreement_score >= high_disagreement_threshold
    if review_required:
        reasons.append("MULTIMODEL_REVIEW_REQUIRED")
    if council is not None:
        reasons.extend(council.reason_codes)
        if council.state.value in {"SPLIT", "RISK_BLOCK", "INSUFFICIENT"}:
            review_required = True
            reasons.append(f"COUNCIL_REVIEW:{council.state.value}")

    return MultimodelPipelineResult(
        disagreement=disagreement,
        council=council,
        review_required=review_required,
        reason_codes=tuple(dict.fromkeys(reasons)),
    )
