from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from math import fsum
from typing import Mapping, Sequence

MULTIMODEL_EVIDENCE_VERSION = "multimodel-evidence-v2-freshness-aware"
_FRESHNESS_EXCLUDED_STATES = frozenset({"STALE", "EXPIRED", "UNAVAILABLE", "MISSING"})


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
    observed_at: datetime | None = None
    generated_at: datetime | None = None
    ttl_seconds: int | None = None
    freshness_state: str | None = None
    freshness_weight: float = 1.0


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


def freshness_weight(*, age_seconds: float, ttl_seconds: int) -> float:
    """Return the versioned evidence weight for a reading still inside its TTL.

    Evidence remains fully weighted for the first half of its provider TTL, then
    decays linearly to 0.25 at the TTL boundary. Readings outside the TTL are not
    eligible for consensus at all; this function never revives stale evidence.
    """
    if ttl_seconds <= 0:
        raise ValueError("ttl_seconds must be positive")
    age = max(0.0, float(age_seconds))
    if age >= ttl_seconds:
        return 0.25
    live_window = ttl_seconds / 2.0
    if age <= live_window:
        return 1.0
    progress = (age - live_window) / live_window
    return round(1.0 - (0.75 * progress), 6)


def _is_consensus_eligible(row: ModelEvidence, minimum_confidence: float) -> bool:
    return (
        row.direction_score is not None
        and row.confidence >= minimum_confidence
        and row.freshness_weight > 0.0
        and (row.freshness_state or "").upper() not in _FRESHNESS_EXCLUDED_STATES
    )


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
    if row.ttl_seconds is not None and row.ttl_seconds <= 0:
        raise ValueError("ttl_seconds must be positive when present")
    if not 0.0 <= float(row.freshness_weight) <= 1.0:
        raise ValueError("freshness_weight must be within 0..1")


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
                "observed_at": row.observed_at,
                "generated_at": row.generated_at,
                "ttl_seconds": row.ttl_seconds,
                "freshness_state": row.freshness_state,
                "freshness_weight": row.freshness_weight,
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
    """Measure freshness-aware cross-model disagreement without trading authority.

    Specialized models are sensors. Expired or unavailable evidence is visible in
    provenance, but excluded from consensus. This assessment never replaces VETO's
    regime, admission, risk, portfolio, Bot Control or execution layers.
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
        and (row.freshness_state or "").upper() not in _FRESHNESS_EXCLUDED_STATES
    }
    active = tuple(sorted(
        row.provider for row in evidence if _is_consensus_eligible(row, minimum_confidence)
    ))
    required = set(required_providers)
    missing = tuple(sorted(required - observed))
    low_confidence = tuple(sorted(
        row.provider
        for row in evidence
        if row.provider in required
        and row.direction_score is not None
        and (row.freshness_state or "").upper() not in _FRESHNESS_EXCLUDED_STATES
        and not _is_consensus_eligible(row, minimum_confidence)
    ))
    reason_codes: list[str] = []
    if any((row.freshness_state or "").upper() in _FRESHNESS_EXCLUDED_STATES for row in evidence):
        reason_codes.append("STALE_EVIDENCE_EXCLUDED")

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
        weights = [
            (max(float(row.confidence), 1.0) / 100.0) * float(row.freshness_weight)
            for row in directional
        ]
        weighted_sum = fsum(float(row.direction_score) * weight for row, weight in zip(directional, weights))
        weight_sum = fsum(weights)
        consensus = weighted_sum / weight_sum
        mean_abs_distance = (
            fsum(abs(float(row.direction_score) - consensus) * weight for row, weight in zip(directional, weights))
            / weight_sum
        )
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
