from __future__ import annotations

from dataclasses import dataclass
from math import isfinite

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
    def finite(value):
        try:
            return type(value) in (int, float) and isfinite(value)
        except OverflowError:
            return False

    if (any(type(v) is not int or v <= 0 for v in (minimum_sample, minimum_blocked))
            or not finite(minimum_block_precision) or not 0 <= minimum_block_precision <= 1
            or any(not finite(v) or v < 0 for v in (minimum_improvement_r, minimum_drawdown_reduction_r))):
        return PersonalEdgePromotionDecision("HOLD_SHADOW",("INVALID_PROMOTION_POLICY",))
    counts = (performance.n, performance.blocked_n, performance.avoided_loss_n, performance.missed_opportunity_n)
    metrics = (performance.avoided_loss_r, performance.missed_opportunity_r,
               performance.actual_total_r, performance.shadow_total_r, performance.actual_mean_r,
               performance.shadow_mean_r, performance.improvement_r, performance.actual_max_drawdown_r,
               performance.shadow_max_drawdown_r, performance.drawdown_reduction_r, performance.block_precision)
    if (any(type(v) is not int or v < 0 for v in counts)
            or performance.blocked_n > performance.n
            or performance.avoided_loss_n + performance.missed_opportunity_n > performance.blocked_n
            or any(v is not None and not finite(v) for v in metrics)
            or (performance.block_precision is not None and not 0 <= performance.block_precision <= 1)):
        return PersonalEdgePromotionDecision("HOLD_SHADOW",("INVALID_SHADOW_METRICS",))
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
    # Summaries round each aggregate to four decimals independently.
    def reconciles(actual, expected):
        return finite(actual) and finite(expected) and abs(actual - expected) <= 0.0002

    p = performance
    if (any(not finite(v) for v in metrics)
            or min(p.avoided_loss_r, p.missed_opportunity_r, p.actual_max_drawdown_r, p.shadow_max_drawdown_r) < 0
            or not reconciles(p.block_precision, p.avoided_loss_n / p.blocked_n)
            or not reconciles(p.improvement_r, p.shadow_total_r - p.actual_total_r)
            or not reconciles(p.improvement_r, p.avoided_loss_r - p.missed_opportunity_r)
            or not reconciles(p.drawdown_reduction_r, p.actual_max_drawdown_r - p.shadow_max_drawdown_r)):
        return PersonalEdgePromotionDecision("HOLD_SHADOW",("INCONSISTENT_SHADOW_AGGREGATES",))
    return PersonalEdgePromotionDecision("ELIGIBLE_FOR_PILOT",())
