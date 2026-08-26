from __future__ import annotations

from dataclasses import dataclass

from .personal_edge_shadow import PersonalEdgeShadowPerformance


@dataclass(frozen=True, slots=True)
class PersonalEdgePromotionDecision:
    status: str
    reasons: tuple[str, ...]


def evaluate_personal_edge_promotion(
    performance: PersonalEdgeShadowPerformance,
    *,
    minimum_sample: int = 150,
    minimum_blocked: int = 30,
    minimum_block_precision: float = 0.60,
    minimum_improvement_r: float = 2.0,
    minimum_drawdown_reduction_r: float = 1.0,
) -> PersonalEdgePromotionDecision:
    reasons=[]
    if performance.n < minimum_sample:
        reasons.append("MINIMUM_SAMPLE_NOT_MET")
    if performance.blocked_n < minimum_blocked:
        reasons.append("MINIMUM_BLOCKED_SAMPLE_NOT_MET")
    if performance.block_precision is None or performance.block_precision < minimum_block_precision:
        reasons.append("BLOCK_PRECISION_TOO_LOW")
    if performance.improvement_r is None or performance.improvement_r < minimum_improvement_r:
        reasons.append("NET_IMPROVEMENT_TOO_LOW")
    if performance.drawdown_reduction_r is None or performance.drawdown_reduction_r < minimum_drawdown_reduction_r:
        reasons.append("DRAWDOWN_REDUCTION_TOO_LOW")
    if performance.sample_status != "PROMOTION_REVIEW":
        reasons.append("SHADOW_REVIEW_NOT_PASSED")
    if reasons:
        return PersonalEdgePromotionDecision("HOLD_SHADOW",tuple(reasons))
    return PersonalEdgePromotionDecision("ELIGIBLE_FOR_PILOT",())
