from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

EfficiencyState = Literal["HIGH", "MEDIUM", "LOW", "INSUFFICIENT"]


@dataclass(frozen=True)
class ResearchLearningRequest:
    experiment_id: str
    posterior_entropy_before: Decimal
    expected_posterior_entropy_after: Decimal
    decision_relevance: Decimal
    requested_risk_multiplier: Decimal
    expected_episodes_to_resolution: int
    expected_hours_to_resolution: Decimal
    independent_periods: int


@dataclass(frozen=True)
class ResearchInformationEfficiency:
    experiment_id: str
    state: EfficiencyState
    expected_information_gain: Decimal
    risk_efficiency: Decimal
    episode_efficiency: Decimal
    time_efficiency: Decimal
    composite_efficiency: Decimal
    research_cap_multiplier: Decimal
    reason: str


def _clamp01(value: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), Decimal(value)))


def assess_information_efficiency(request: ResearchLearningRequest) -> ResearchInformationEfficiency:
    """Rank research by expected uncertainty reduction per unit of risk, data and time.

    This score is intentionally conservative: it never increases an upstream research cap.
    Decision relevance prevents an experiment from looking efficient merely because it learns
    a statistically easy but economically irrelevant quantity.
    """
    before = max(Decimal("0"), Decimal(request.posterior_entropy_before))
    after = max(Decimal("0"), Decimal(request.expected_posterior_entropy_after))
    if before <= 0 or request.expected_episodes_to_resolution <= 0 or Decimal(request.expected_hours_to_resolution) <= 0:
        return ResearchInformationEfficiency(
            request.experiment_id, "INSUFFICIENT", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"),
            "information-efficiency inputs are incomplete or non-positive",
        )

    raw_gain = max(Decimal("0"), before - after)
    normalized_gain = _clamp01(raw_gain / before)
    relevance = _clamp01(Decimal(request.decision_relevance))
    information_gain = normalized_gain * relevance

    risk = max(Decimal("0.0025"), Decimal(request.requested_risk_multiplier))
    risk_efficiency = _clamp01(information_gain / (risk / Decimal("0.05")))

    episodes = Decimal(request.expected_episodes_to_resolution)
    episode_efficiency = _clamp01(information_gain * Decimal("80") / episodes)

    hours = Decimal(request.expected_hours_to_resolution)
    time_efficiency = _clamp01(information_gain * Decimal("72") / hours)

    periods_factor = _clamp01(Decimal(request.independent_periods) / Decimal("4"))
    composite = _clamp01(
        Decimal("0.40") * risk_efficiency
        + Decimal("0.25") * episode_efficiency
        + Decimal("0.20") * time_efficiency
        + Decimal("0.15") * periods_factor
    )

    if information_gain < Decimal("0.08") or composite < Decimal("0.20"):
        state: EfficiencyState = "LOW"
        cap = Decimal("0.25")
        reason = "expected information gain is weak relative to research cost"
    elif composite < Decimal("0.55"):
        state = "MEDIUM"
        cap = Decimal("0.60")
        reason = "experiment has useful but not dominant learning efficiency"
    else:
        state = "HIGH"
        cap = Decimal("1.00")
        reason = "experiment has strong expected information gain per unit of research cost"

    return ResearchInformationEfficiency(
        request.experiment_id,
        state,
        information_gain,
        risk_efficiency,
        episode_efficiency,
        time_efficiency,
        composite,
        cap,
        reason,
    )


def rank_information_efficiency(requests: Sequence[ResearchLearningRequest]) -> tuple[ResearchInformationEfficiency, ...]:
    assessments = [assess_information_efficiency(x) for x in requests]
    return tuple(sorted(assessments, key=lambda x: (-x.composite_efficiency, x.experiment_id)))
