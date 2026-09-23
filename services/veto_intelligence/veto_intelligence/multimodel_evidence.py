from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from enum import StrEnum
from math import fsum
from typing import Mapping, Sequence

MULTIMODEL_EVIDENCE_VERSION = "multimodel-evidence-v1"


class EvidenceState(StrEnum):
    READY = "READY"
    DEGRADED = "DEGRADED"
    INSUFFICIENT = "INSUFFICIENT"


@dataclass(frozen=True, slots=True)
class ModelEvidence:
    provider: str
    model_version: str
    signal_name: str
    direction_score: float | None
    confidence: float
    uncertainty: float | None
    horizon: str
    evidence_reference: str
    metadata: Mapping[str, object]


@dataclass(frozen=True, slots=True)
class DisagreementAssessment:
    state: EvidenceState
    disagreement_score: float
    consensus_direction: float | None
    active_providers: tuple[str, ...]
    missing_providers: tuple[str, ...]
    reason_codes: tuple[str, ...]
    assessment_key: str
    grants_decision_authority: bool = False
    grants_risk_authority: bool = False
    grants_execution_authority: bool = False
    methodology_version: str = MULTIMODEL_EVIDENCE_VERSION


def _validate(row: ModelEvidence) -> None:
    if not row.provider.strip() or not row.model_version.strip() or not row.signal_name.strip():
        raise ValueError("provider, model_version and signal_name are required")
    if not row.horizon.strip() or not row.evidence_reference.strip():
        raise ValueError("horizon and evidence_reference are required")
    if not 0.0 <= float(row.confidence) <= 100.0:
        raise ValueError("confidence must be within 0..100")
    if row.direction_score is not None and not -1.0 <= float(row.direction_score) <= 1.0:
        raise ValueError("direction_score must be within -1..1")
    if row.uncertainty is not None and not 0.0 <= float(row.uncertainty) <= 1.0:
        raise ValueError("uncertainty must be within 0..1")


def _key(rows: Sequence[ModelEvidence], required_providers: Sequence[str]) -> str:
    payload = {
        "providers": [
            {
                "provider": row.provider,
                "model_version": row.model_version,
                "signal_name": row.signal_name,
                "direction_score": row.direction_score,
                "confidence": row.confidence,
                "uncertainty": row.uncertainty,
                "horizon": row.horizon,
                "evidence_reference": row.evidence_reference,
                "metadata": dict(row.metadata),
            }
            for row in sorted(rows, key=lambda item: (item.provider, item.signal_name))
        ],
        "required_providers": sorted(set(required_providers)),
        "version": MULTIMODEL_EVIDENCE_VERSION,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode()).hexdigest()


def assess_multimodel_disagreement(
    evidence: Sequence[ModelEvidence],
    *,
    required_providers: Sequence[str] = ("VETO_CORE",),
    minimum_confidence: float = 35.0,
) -> DisagreementAssessment:
    """Measure cross-model disagreement without granting trading authority.

    Specialized models are sensors. This assessment never replaces VETO's regime,
    admission, risk, portfolio, Bot Control or execution layers.
    """
    if not 0.0 <= minimum_confidence <= 100.0:
        raise ValueError("minimum_confidence must be within 0..100")
    if len({row.provider for row in evidence}) != len(evidence):
        raise ValueError("only one evidence row per provider is allowed")
    for row in evidence:
        _validate(row)

    observed = {
        row.provider
        for row in evidence
        if row.direction_score is not None
    }
    active = tuple(sorted(
        row.provider
        for row in evidence
        if row.direction_score is not None and row.confidence >= minimum_confidence
    ))
    required = set(required_providers)
    missing = tuple(sorted(required - observed))
    low_confidence = tuple(sorted((required & observed) - set(active)))
    reason_codes: list[str] = []

    directional = [row for row in evidence if row.provider in active]
    if missing:
        reason_codes.append("REQUIRED_PROVIDER_MISSING")
    if low_confidence:
        reason_codes.append("REQUIRED_PROVIDER_LOW_CONFIDENCE")
    if len(directional) < 2:
        reason_codes.append("INSUFFICIENT_DIRECTIONAL_PROVIDERS")
        state = EvidenceState.INSUFFICIENT
        consensus = directional[0].direction_score if directional else None
        disagreement = 0.0
    else:
        weights = [max(float(row.confidence), 1.0) / 100.0 for row in directional]
        weighted_sum = fsum(float(row.direction_score) * weight for row, weight in zip(directional, weights))
        weight_sum = fsum(weights)
        consensus = weighted_sum / weight_sum
        mean_abs_distance = fsum(abs(float(row.direction_score) - consensus) * weight for row, weight in zip(directional, weights)) / weight_sum
        disagreement = min(100.0, max(0.0, mean_abs_distance * 100.0))
        if disagreement >= 50.0:
            reason_codes.append("HIGH_CROSS_MODEL_DISAGREEMENT")
        elif disagreement >= 25.0:
            reason_codes.append("MODERATE_CROSS_MODEL_DISAGREEMENT")
        else:
            reason_codes.append("LOW_CROSS_MODEL_DISAGREEMENT")
        state = EvidenceState.DEGRADED if missing else EvidenceState.READY

    return DisagreementAssessment(
        state=state,
        disagreement_score=round(disagreement, 6),
        consensus_direction=None if consensus is None else round(float(consensus), 6),
        active_providers=active,
        missing_providers=missing,
        reason_codes=tuple(dict.fromkeys(reason_codes)),
        assessment_key=_key(evidence, required_providers),
    )
