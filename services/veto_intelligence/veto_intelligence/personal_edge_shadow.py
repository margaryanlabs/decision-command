from __future__ import annotations

from dataclasses import dataclass
from math import isfinite
from statistics import mean
from typing import Iterable

from .personal_edge import PersonalRiskAssessment


PERSONAL_EDGE_SHADOW_VERSION = "personal-edge-shadow-v1"


@dataclass(frozen=True, slots=True)
class PersonalEdgeShadowRun:
    shadow_action: str
    shadow_state: str
    confidence: float
    risk_score: float
    actual_realized_r: float
    actual_return_bps: float
    counterfactual_realized_r: float
    counterfactual_return_bps: float
    avoided_loss_r: float
    missed_opportunity_r: float
    protected_return_bps: float
    foregone_return_bps: float
    matched_segments: tuple[str, ...]
    methodology_version: str = PERSONAL_EDGE_SHADOW_VERSION


@dataclass(frozen=True, slots=True)
class PersonalEdgeShadowPerformance:
    n: int
    blocked_n: int
    avoided_loss_n: int
    missed_opportunity_n: int
    avoided_loss_r: float
    missed_opportunity_r: float
    actual_total_r: float
    shadow_total_r: float
    actual_mean_r: float | None
    shadow_mean_r: float | None
    improvement_r: float | None
    actual_max_drawdown_r: float | None
    shadow_max_drawdown_r: float | None
    drawdown_reduction_r: float | None
    block_precision: float | None
    sample_status: str


def evaluate_shadow_run(
    assessment: PersonalRiskAssessment,
    *,
    realized_r: float,
    net_return_bps: float,
) -> PersonalEdgeShadowRun:
    if not isfinite(realized_r) or not isfinite(net_return_bps):
        raise ValueError("verified outcome must be finite")
    blocked = assessment.state in {"WAIT", "VETO"}
    shadow_action = assessment.state if blocked else "TAKE"
    cf_r = 0.0 if blocked else realized_r
    cf_bps = 0.0 if blocked else net_return_bps
    avoided_loss_r = max(0.0, -realized_r) if blocked else 0.0
    missed_opportunity_r = max(0.0, realized_r) if blocked else 0.0
    protected_bps = max(0.0, -net_return_bps) if blocked else 0.0
    foregone_bps = max(0.0, net_return_bps) if blocked else 0.0
    return PersonalEdgeShadowRun(
        shadow_action=shadow_action,
        shadow_state=assessment.state,
        confidence=max(0.0, min(1.0, assessment.confidence)),
        risk_score=max(0.0, min(100.0, assessment.risk_score)),
        actual_realized_r=realized_r,
        actual_return_bps=net_return_bps,
        counterfactual_realized_r=cf_r,
        counterfactual_return_bps=cf_bps,
        avoided_loss_r=avoided_loss_r,
        missed_opportunity_r=missed_opportunity_r,
        protected_return_bps=protected_bps,
        foregone_return_bps=foregone_bps,
        matched_segments=assessment.matched_segments,
    )


def _max_drawdown(values: list[float]) -> float:
    equity = 0.0
    peak = 0.0
    worst = 0.0
    for value in values:
        equity += value
        peak = max(peak, equity)
        worst = max(worst, peak - equity)
    return worst


def summarize_shadow_performance(
    runs: Iterable[PersonalEdgeShadowRun],
    *,
    minimum_sample: int = 50,
    promotion_sample: int = 100,
    minimum_block_precision: float = 0.55,
) -> PersonalEdgeShadowPerformance:
    sample=list(runs)
    n=len(sample)
    if n == 0:
        return PersonalEdgeShadowPerformance(0,0,0,0,0.0,0.0,0.0,0.0,None,None,None,None,None,None,None,"INSUFFICIENT")
    blocked=[r for r in sample if r.shadow_action in {"WAIT","VETO"}]
    avoided=[r for r in blocked if r.actual_realized_r < 0]
    missed=[r for r in blocked if r.actual_realized_r > 0]
    actual=[r.actual_realized_r for r in sample]
    shadow=[r.counterfactual_realized_r for r in sample]
    actual_total=sum(actual); shadow_total=sum(shadow)
    actual_dd=_max_drawdown(actual); shadow_dd=_max_drawdown(shadow)
    precision=(len(avoided)/len(blocked)) if blocked else None
    improvement=shadow_total-actual_total
    dd_reduction=actual_dd-shadow_dd
    status="INSUFFICIENT"
    if n >= minimum_sample:
        status="OBSERVED"
    if (
        n >= promotion_sample and blocked and precision is not None
        and precision >= minimum_block_precision
        and improvement > 0 and dd_reduction > 0
    ):
        status="PROMOTION_REVIEW"
    return PersonalEdgeShadowPerformance(
        n=n,
        blocked_n=len(blocked),
        avoided_loss_n=len(avoided),
        missed_opportunity_n=len(missed),
        avoided_loss_r=round(sum(r.avoided_loss_r for r in sample),4),
        missed_opportunity_r=round(sum(r.missed_opportunity_r for r in sample),4),
        actual_total_r=round(actual_total,4),
        shadow_total_r=round(shadow_total,4),
        actual_mean_r=round(mean(actual),4),
        shadow_mean_r=round(mean(shadow),4),
        improvement_r=round(improvement,4),
        actual_max_drawdown_r=round(actual_dd,4),
        shadow_max_drawdown_r=round(shadow_dd,4),
        drawdown_reduction_r=round(dd_reduction,4),
        block_precision=round(precision,4) if precision is not None else None,
        sample_status=status,
    )
