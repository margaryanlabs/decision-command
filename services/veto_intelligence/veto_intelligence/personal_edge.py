from __future__ import annotations

from dataclasses import dataclass
from statistics import mean
from typing import Iterable


PERSONAL_EDGE_VERSION = "personal-edge-v1"


@dataclass(frozen=True, slots=True)
class BehavioralObservation:
    user_id: str
    account_id: str
    decision_id: str
    strategy_tag: str
    market_regime: str
    leverage: float
    planned_risk_pct: float
    pretrade_drawdown_pct: float
    prior_win_streak: int
    prior_loss_streak: int
    realized_r: float
    net_return_bps: float


@dataclass(frozen=True, slots=True)
class BehavioralSegmentPerformance:
    segment_key: str
    n: int
    win_rate: float | None
    expectancy_r: float | None
    mean_return_bps: float | None
    sample_status: str


@dataclass(frozen=True, slots=True)
class PersonalRiskContext:
    leverage: float
    planned_risk_pct: float
    pretrade_drawdown_pct: float
    prior_win_streak: int
    prior_loss_streak: int
    market_regime: str
    strategy_tag: str


@dataclass(frozen=True, slots=True)
class PersonalRiskAssessment:
    state: str
    risk_score: float
    confidence: float
    reasons: tuple[str, ...]
    matched_segments: tuple[str, ...]
    calculation_version: str = PERSONAL_EDGE_VERSION


def summarize_segment(
    segment_key: str,
    rows: Iterable[BehavioralObservation],
    *,
    minimum_sample: int = 30,
) -> BehavioralSegmentPerformance:
    sample=list(rows)
    n=len(sample)
    if n < minimum_sample:
        return BehavioralSegmentPerformance(segment_key,n,None,None,None,"INSUFFICIENT")
    wins=sum(row.realized_r > 0 for row in sample)
    return BehavioralSegmentPerformance(
        segment_key=segment_key,
        n=n,
        win_rate=round(wins/n,4),
        expectancy_r=round(mean(row.realized_r for row in sample),4),
        mean_return_bps=round(mean(row.net_return_bps for row in sample),2),
        sample_status="OBSERVED",
    )


def _bucket_leverage(value: float) -> str:
    if value < 1.0: return "LT1X"
    if value < 2.0: return "1_2X"
    if value < 3.0: return "2_3X"
    return "GE3X"


def _bucket_drawdown(value: float) -> str:
    value=abs(value)
    if value < 1.0: return "DD_LT1"
    if value < 2.0: return "DD_1_2"
    if value < 5.0: return "DD_2_5"
    return "DD_GE5"


def behavioral_segment_keys(context: PersonalRiskContext) -> tuple[str,...]:
    keys=[
        f"REGIME:{context.market_regime.upper()}",
        f"STRATEGY:{context.strategy_tag.upper() or 'UNSPECIFIED'}",
        f"LEVERAGE:{_bucket_leverage(context.leverage)}",
        f"DRAWDOWN:{_bucket_drawdown(context.pretrade_drawdown_pct)}",
    ]
    if context.prior_win_streak >= 3:
        keys.append("AFTER_WIN_STREAK_GE3")
    if context.prior_loss_streak >= 2:
        keys.append("AFTER_LOSS_STREAK_GE2")
    if context.planned_risk_pct >= 2.0:
        keys.append("PLANNED_RISK_GE2PCT")
    return tuple(keys)


def assess_personal_risk(
    context: PersonalRiskContext,
    performance: dict[str, BehavioralSegmentPerformance],
    *,
    minimum_confident_segments: int = 2,
    veto_expectancy_r: float = -0.20,
    wait_expectancy_r: float = -0.05,
) -> PersonalRiskAssessment:
    matched=[]
    negative=[]
    for key in behavioral_segment_keys(context):
        row=performance.get(key)
        if row is None or row.sample_status != "OBSERVED" or row.expectancy_r is None:
            continue
        matched.append(key)
        if row.expectancy_r <= wait_expectancy_r:
            negative.append(row)

    # Sparse personal history must never create a behavioral veto.
    if len(matched) < minimum_confident_segments:
        return PersonalRiskAssessment("INSUFFICIENT_HISTORY",0.0,0.0,("PERSONAL_SAMPLE_INSUFFICIENT",),tuple(matched))

    worst=min((row.expectancy_r for row in negative),default=0.0)
    avg=mean(row.expectancy_r or 0.0 for row in (performance[k] for k in matched))
    confidence=min(1.0, sum(min(100,row.n) for row in (performance[k] for k in matched))/(100.0*len(matched)))

    reasons=[]
    if context.leverage >= 3.0: reasons.append("HIGH_LEVERAGE_CONTEXT")
    if context.pretrade_drawdown_pct <= -2.0: reasons.append("ELEVATED_PRETRADE_DRAWDOWN")
    if context.prior_loss_streak >= 2: reasons.append("RECENT_LOSS_STREAK")
    if context.prior_win_streak >= 3: reasons.append("RECENT_WIN_STREAK")
    if negative: reasons.append("NEGATIVE_PERSONAL_EXPECTANCY_IN_MATCHED_SEGMENT")

    risk_score=max(0.0,min(100.0,(-min(0.0,avg))*120.0 + (-min(0.0,worst))*80.0))
    if confidence >= 0.60 and len(negative) >= 2 and worst <= veto_expectancy_r:
        state="VETO"
    elif confidence >= 0.45 and negative:
        state="WAIT"
    else:
        state="CLEAR"
    return PersonalRiskAssessment(state,round(risk_score,1),round(confidence,3),tuple(reasons),tuple(matched))
