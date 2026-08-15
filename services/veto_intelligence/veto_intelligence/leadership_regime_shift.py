from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

LeadershipShiftState = Literal["STABLE", "DECAYING", "SHIFTED", "INSUFFICIENT"]


@dataclass(frozen=True)
class LeadershipWindow:
    leader_score: Decimal
    lagger_score: Decimal
    confidence: Decimal


@dataclass(frozen=True)
class LeadershipRegimeAssessment:
    state: LeadershipShiftState
    recent_leader_score: Decimal
    recent_lagger_score: Decimal
    confidence_retention: Decimal
    trusted_prior_weight: Decimal
    reason: str


def assess_leadership_regime_shift(
    baseline: Sequence[LeadershipWindow],
    recent: Sequence[LeadershipWindow],
    *,
    min_baseline_n: int = 12,
    min_recent_n: int = 6,
    decay_retention: Decimal = Decimal("0.65"),
    shift_retention: Decimal = Decimal("0.35"),
) -> LeadershipRegimeAssessment:
    if len(baseline) < min_baseline_n or len(recent) < min_recent_n:
        return LeadershipRegimeAssessment("INSUFFICIENT", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), "not enough independent lead/lag windows")

    def avg(xs: Sequence[Decimal]) -> Decimal:
        return sum(xs, Decimal("0")) / Decimal(len(xs))

    base_lead = avg([w.leader_score * w.confidence for w in baseline])
    recent_lead = avg([w.leader_score * w.confidence for w in recent])
    recent_lag = avg([w.lagger_score * w.confidence for w in recent])
    if base_lead <= 0:
        return LeadershipRegimeAssessment("INSUFFICIENT", recent_lead, recent_lag, Decimal("0"), Decimal("0"), "baseline does not establish a positive leadership prior")

    retention = max(Decimal("0"), min(Decimal("2"), recent_lead / base_lead))
    role_reversal = recent_lag > recent_lead and recent_lag >= Decimal("0.30")

    if role_reversal or retention <= shift_retention:
        return LeadershipRegimeAssessment("SHIFTED", recent_lead, recent_lag, retention, Decimal("0"), "fresh windows no longer support the historical leader; prior must not rescue fragmentation exclusions")
    if retention <= decay_retention:
        prior_weight = max(Decimal("0.10"), min(Decimal("0.50"), retention))
        return LeadershipRegimeAssessment("DECAYING", recent_lead, recent_lag, retention, prior_weight, "leadership evidence is decaying; historical prior is sharply discounted")

    prior_weight = min(Decimal("1"), max(Decimal("0.50"), retention))
    return LeadershipRegimeAssessment("STABLE", recent_lead, recent_lag, retention, prior_weight, "fresh lead/lag windows continue to support the historical leadership regime")
