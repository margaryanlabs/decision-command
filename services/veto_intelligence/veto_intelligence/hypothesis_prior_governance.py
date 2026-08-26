from __future__ import annotations

from dataclasses import dataclass

from .hypothesis_memory import HypothesisPerformance


@dataclass(frozen=True, slots=True)
class HypothesisPriorPromotion:
    status: str
    approved_prior: float | None
    reasons: tuple[str, ...]


def evaluate_prior_promotion(
    performance: HypothesisPerformance,
    *,
    minimum_sample: int = 50,
    maximum_false_alarm_rate: float = 0.30,
    minimum_material_outcome_rate: float = 0.35,
    maximum_shift: float = 0.12,
) -> HypothesisPriorPromotion:
    reasons=[]
    if performance.suggested_prior is None or performance.observed_prior is None:
        reasons.append("INSUFFICIENT_SAMPLE")
    if performance.n < minimum_sample:
        reasons.append("MINIMUM_SAMPLE_NOT_MET")
    if performance.false_alarm_rate is None or performance.false_alarm_rate > maximum_false_alarm_rate:
        reasons.append("FALSE_ALARM_RATE_TOO_HIGH")
    if performance.material_outcome_rate is None or performance.material_outcome_rate < minimum_material_outcome_rate:
        reasons.append("MATERIAL_OUTCOME_RATE_TOO_LOW")
    if performance.suggested_prior is not None and performance.observed_prior is not None:
        if abs(performance.suggested_prior-performance.observed_prior) > maximum_shift+1e-9:
            reasons.append("PRIOR_SHIFT_EXCEEDS_POLICY")
    if reasons:
        return HypothesisPriorPromotion("HOLD_RESEARCH",None,tuple(reasons))
    return HypothesisPriorPromotion("ELIGIBLE_FOR_SHADOW",performance.suggested_prior,())
