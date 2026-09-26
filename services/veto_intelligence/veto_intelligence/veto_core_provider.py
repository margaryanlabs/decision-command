from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from .multimodel_evidence import ModelEvidence

VETO_CORE_PROVIDER_VERSION = "veto-core-provider-v2-freshness-provenance"


@dataclass(frozen=True, slots=True)
class VetoCoreSignal:
    model_version: str
    direction_score: float | None
    confidence: float
    horizon: str
    evidence_reference: str
    regime: str | None = None
    admission_state: str | None = None
    generated_at: datetime | None = None


def normalize_veto_core_signal(signal: VetoCoreSignal) -> ModelEvidence:
    """Represent existing VETO evidence inside multimodel comparison.

    This adapter does not recompute regime/admission; it only projects already
    canonical VETO evidence into the shared comparison contract.
    """
    if signal.direction_score is not None and not -1.0 <= float(signal.direction_score) <= 1.0:
        raise ValueError("direction_score must be within -1..1")
    if not 0.0 <= float(signal.confidence) <= 100.0:
        raise ValueError("confidence must be within 0..100")
    if not signal.model_version.strip() or not signal.horizon.strip() or not signal.evidence_reference.strip():
        raise ValueError("model_version, horizon and evidence_reference are required")

    return ModelEvidence(
        provider="VETO_CORE",
        model_version=signal.model_version,
        signal_name="canonical_veto_signal",
        direction_score=signal.direction_score,
        confidence=signal.confidence,
        uncertainty=None,
        horizon=signal.horizon,
        evidence_reference=signal.evidence_reference,
        metadata={
            "regime": signal.regime,
            "admission_state": signal.admission_state,
            "provider_contract": VETO_CORE_PROVIDER_VERSION,
            "grants_decision_authority": False,
            "grants_execution_authority": False,
        },
        generated_at=signal.generated_at,
    )
