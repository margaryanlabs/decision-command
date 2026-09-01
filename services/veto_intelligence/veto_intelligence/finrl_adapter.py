from __future__ import annotations

from dataclasses import dataclass

from .multimodel_evidence import ModelEvidence

FINRL_ADAPTER_VERSION = "finrl-shadow-adapter-v1"


@dataclass(frozen=True, slots=True)
class FinRLShadowSignal:
    policy_id: str
    action_score: float
    confidence: float
    horizon: str
    evidence_reference: str


def normalize_finrl_shadow_signal(signal: FinRLShadowSignal) -> ModelEvidence:
    """Normalize FinRL output as SHADOW evidence only."""
    if not -1.0 <= float(signal.action_score) <= 1.0:
        raise ValueError("action_score must be within -1..1")
    if not 0.0 <= float(signal.confidence) <= 100.0:
        raise ValueError("confidence must be within 0..100")
    if not signal.policy_id.strip() or not signal.horizon.strip() or not signal.evidence_reference.strip():
        raise ValueError("policy_id, horizon and evidence_reference are required")
    return ModelEvidence(
        provider="FINRL_POLICY",
        model_version=signal.policy_id,
        signal_name="shadow_policy_action",
        direction_score=float(signal.action_score),
        confidence=float(signal.confidence),
        uncertainty=None,
        horizon=signal.horizon,
        evidence_reference=signal.evidence_reference,
        metadata={
            "evidence_class": "SHADOW_RESEARCH_ONLY",
            "provider_contract": FINRL_ADAPTER_VERSION,
            "grants_model_promotion_authority": False,
            "grants_decision_authority": False,
            "grants_execution_authority": False,
        },
    )
