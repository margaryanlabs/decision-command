from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

from .multimodel_evidence import ModelEvidence

NARRATIVE_PROVIDER_VERSION = "financial-narrative-provider-v1"


@dataclass(frozen=True, slots=True)
class FinancialNarrativeAssessment:
    provider_model: str
    event_type: str
    direction_score: float
    confidence: float
    magnitude: str
    horizon: str
    novelty: str
    priced_state: str
    affected_assets: tuple[str, ...]
    source_reference: str
    rationale: tuple[str, ...]


def normalize_financial_narrative(
    assessment: FinancialNarrativeAssessment,
    *,
    provider: str = "FINGPT",
    metadata: Mapping[str, object] | None = None,
) -> ModelEvidence:
    """Normalize FinGPT/financial-NLP output as event evidence for VETO.

    Sentiment alone is deliberately insufficient. The contract preserves event
    type, magnitude, horizon, novelty, priced-state and affected assets so VETO's
    own macro/event/risk layers can decide how much weight the evidence deserves.
    """
    if not -1.0 <= float(assessment.direction_score) <= 1.0:
        raise ValueError("narrative direction_score must be within -1..1")
    if not 0.0 <= float(assessment.confidence) <= 100.0:
        raise ValueError("narrative confidence must be within 0..100")
    required = (
        provider,
        assessment.provider_model,
        assessment.event_type,
        assessment.magnitude,
        assessment.horizon,
        assessment.novelty,
        assessment.priced_state,
        assessment.source_reference,
    )
    if any(not str(value).strip() for value in required):
        raise ValueError("narrative identity and classification fields are required")

    payload = {
        "event_type": assessment.event_type,
        "magnitude": assessment.magnitude,
        "novelty": assessment.novelty,
        "priced_state": assessment.priced_state,
        "affected_assets": list(assessment.affected_assets),
        "rationale": list(assessment.rationale),
        "provider_contract": NARRATIVE_PROVIDER_VERSION,
        "grants_decision_authority": False,
        "grants_execution_authority": False,
    }
    if metadata:
        payload.update(dict(metadata))

    return ModelEvidence(
        provider=provider.strip().upper(),
        model_version=assessment.provider_model,
        signal_name="financial_narrative",
        direction_score=float(assessment.direction_score),
        confidence=float(assessment.confidence),
        uncertainty=None,
        horizon=assessment.horizon,
        evidence_reference=assessment.source_reference,
        metadata=payload,
    )
