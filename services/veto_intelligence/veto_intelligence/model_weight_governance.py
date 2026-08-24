from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum

from .adaptive_factor_weights import FactorWeightProposal, WeightProposalState
from .proof_of_edge import ProofVerdict


class WeightPromotionDecision(StrEnum):
    REJECT = "REJECT"
    CHALLENGER_ONLY = "CHALLENGER_ONLY"
    APPROVE_PROMOTION = "APPROVE_PROMOTION"


@dataclass(frozen=True)
class WeightEvaluationEvidence:
    baseline_proof: ProofVerdict
    challenger_proof: ProofVerdict
    baseline_mean_net_bps: Decimal
    challenger_mean_net_bps: Decimal
    baseline_ece: Decimal
    challenger_ece: Decimal
    shadow_sample_size: int
    quarantined_factors: tuple[str, ...] = ()
    operator_approved: bool = False


@dataclass(frozen=True)
class WeightPromotionResult:
    decision: WeightPromotionDecision
    reason_codes: tuple[str, ...]


_PROOF_RANK = {
    ProofVerdict.INSUFFICIENT: 0,
    ProofVerdict.WEAK: 1,
    ProofVerdict.VALID: 2,
    ProofVerdict.STRONG: 3,
}


def evaluate_weight_promotion(
    *,
    proposal: FactorWeightProposal,
    evidence: WeightEvaluationEvidence,
    minimum_shadow_sample: int = 200,
    minimum_net_improvement_bps: Decimal = Decimal("0.25"),
    maximum_ece_regression: Decimal = Decimal("0.02"),
) -> WeightPromotionResult:
    reasons: list[str] = []

    if proposal.state is WeightProposalState.REJECT:
        return WeightPromotionResult(WeightPromotionDecision.REJECT, ("WEIGHT_PROPOSAL_REJECTED",))
    if proposal.state is WeightProposalState.HOLD:
        reasons.append("WEIGHT_PROPOSAL_ON_HOLD")
    if evidence.shadow_sample_size < minimum_shadow_sample:
        reasons.append("INSUFFICIENT_CHALLENGER_SHADOW_SAMPLE")
    if evidence.quarantined_factors:
        reasons.append("QUARANTINED_FACTOR_PRESENT")
    if _PROOF_RANK[evidence.challenger_proof] < _PROOF_RANK[ProofVerdict.VALID]:
        reasons.append("CHALLENGER_PROOF_NOT_VALID")
    if _PROOF_RANK[evidence.challenger_proof] < _PROOF_RANK[evidence.baseline_proof]:
        reasons.append("CHALLENGER_PROOF_REGRESSED")
    if evidence.challenger_mean_net_bps - evidence.baseline_mean_net_bps < minimum_net_improvement_bps:
        reasons.append("NET_EDGE_IMPROVEMENT_TOO_SMALL")
    if evidence.challenger_ece - evidence.baseline_ece > maximum_ece_regression:
        reasons.append("CALIBRATION_REGRESSED")

    if reasons:
        return WeightPromotionResult(WeightPromotionDecision.CHALLENGER_ONLY, tuple(dict.fromkeys(reasons)))

    if not evidence.operator_approved:
        return WeightPromotionResult(
            WeightPromotionDecision.CHALLENGER_ONLY,
            ("OPERATOR_APPROVAL_REQUIRED",),
        )

    return WeightPromotionResult(WeightPromotionDecision.APPROVE_PROMOTION, ())
