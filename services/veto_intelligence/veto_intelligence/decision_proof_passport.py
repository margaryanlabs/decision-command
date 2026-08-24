from __future__ import annotations

from dataclasses import asdict, dataclass
from decimal import Decimal
from typing import Any

from .proof_evidence_gate import ProofEvidenceDirective
from .proof_of_edge import ProofReport


DECISION_PROOF_PASSPORT_VERSION = "decision-proof-passport-v1"


@dataclass(frozen=True)
class DecisionProofPassport:
    decision_id: str
    asset: str
    decision: str
    regime: str
    strategy: str
    confidence: Decimal
    proof_verdict: str
    proof_authority: str
    proof_n: int
    mean_net_bps: Decimal
    calibration_error: Decimal
    false_veto_rate: Decimal
    prevented_loss_bps: Decimal
    evidence_valid: bool
    evidence_reasons: tuple[str, ...]
    model_version: str
    feature_version: str
    version: str = DECISION_PROOF_PASSPORT_VERSION

    def to_dict(self) -> dict[str, Any]:
        raw = asdict(self)
        for key, value in tuple(raw.items()):
            if isinstance(value, Decimal):
                raw[key] = str(value)
        raw["evidence_reasons"] = list(self.evidence_reasons)
        return raw


def build_decision_proof_passport(
    *,
    decision_id: str,
    asset: str,
    decision: str,
    regime: str,
    strategy: str,
    confidence: Decimal,
    proof: ProofReport,
    evidence: ProofEvidenceDirective,
    model_version: str,
    feature_version: str,
) -> DecisionProofPassport:
    if not decision_id.strip():
        raise ValueError("decision_id is required")
    if not asset.strip() or not regime.strip() or not strategy.strip():
        raise ValueError("asset, regime and strategy are required")
    if not Decimal("0") <= confidence <= Decimal("1"):
        raise ValueError("confidence must be within 0..1")
    if not model_version.strip() or not feature_version.strip():
        raise ValueError("model_version and feature_version are required")

    return DecisionProofPassport(
        decision_id=decision_id,
        asset=asset,
        decision=decision,
        regime=regime,
        strategy=strategy,
        confidence=confidence,
        proof_verdict=proof.verdict.value,
        proof_authority=evidence.authority.value,
        proof_n=proof.n,
        mean_net_bps=proof.mean_net_bps,
        calibration_error=proof.expected_calibration_error,
        false_veto_rate=proof.false_veto_rate,
        prevented_loss_bps=proof.prevented_loss_bps,
        evidence_valid=evidence.evidence_valid,
        evidence_reasons=evidence.reason_codes,
        model_version=model_version,
        feature_version=feature_version,
    )
