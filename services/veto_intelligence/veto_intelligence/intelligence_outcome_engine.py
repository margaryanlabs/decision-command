from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from math import isfinite
from typing import Iterable


INTELLIGENCE_OUTCOME_VERSION = "fio-outcome-v1"


class IntelligenceOutcomeClass(str, Enum):
    USEFUL_EARLY_SIGNAL = "USEFUL_EARLY_SIGNAL"
    CONFIRMED_LATE = "CONFIRMED_LATE"
    FALSE_ALARM = "FALSE_ALARM"
    DECISION_CHANGING = "DECISION_CHANGING"
    NON_MATERIAL = "NON_MATERIAL"
    PREVENTED_LOSS = "PREVENTED_LOSS"
    MISSED_OPPORTUNITY = "MISSED_OPPORTUNITY"
    UNRESOLVED = "UNRESOLVED"


@dataclass(frozen=True, slots=True)
class IntelligenceMarketOutcome:
    start_price: float
    end_price: float
    forward_return_bps: float
    max_favorable_excursion_bps: float
    max_adverse_excursion_bps: float
    realized_range_bps: float
    observation_count: int


@dataclass(frozen=True, slots=True)
class IntelligenceOutcomeAssessment:
    classification: IntelligenceOutcomeClass
    materiality: float
    changed_decision: bool
    notes: str
    methodology_version: str = INTELLIGENCE_OUTCOME_VERSION


def measure_market_outcome(prices: Iterable[float]) -> IntelligenceMarketOutcome | None:
    clean = [float(value) for value in prices if isinstance(value, (int, float)) and isfinite(float(value)) and float(value) > 0]
    if len(clean) < 2:
        return None
    start = clean[0]
    end = clean[-1]
    returns = [(price / start - 1.0) * 10_000 for price in clean]
    return IntelligenceMarketOutcome(
        start_price=start,
        end_price=end,
        forward_return_bps=returns[-1],
        max_favorable_excursion_bps=max(returns),
        max_adverse_excursion_bps=min(returns),
        realized_range_bps=(max(clean) - min(clean)) / start * 10_000,
        observation_count=len(clean),
    )


def _materiality(outcome: IntelligenceMarketOutcome, *, expected_move_bps: float) -> float:
    if expected_move_bps <= 0:
        raise ValueError("expected_move_bps must be positive")
    path_move = max(
        abs(outcome.forward_return_bps),
        abs(outcome.max_favorable_excursion_bps),
        abs(outcome.max_adverse_excursion_bps),
        outcome.realized_range_bps * 0.70,
    )
    return round(min(1.0, path_move / expected_move_bps), 4)


def classify_intelligence_outcome(
    *,
    decision_impact: str,
    warning_state: str,
    confidence: float,
    coverage: float,
    fail_closed: bool,
    market_outcome: IntelligenceMarketOutcome | None,
    decision_changed: bool = False,
    avoided_adverse_move: bool = False,
    expected_move_bps: float = 250.0,
    false_alarm_max_move_bps: float = 80.0,
) -> IntelligenceOutcomeAssessment:
    """Judge what the assessment actually claimed, without hindsight credit.

    FIO is primarily a risk/intelligence layer. WAIT/VETO/REDUCE/EXIT/RECONSIDER
    are evaluated against subsequent material market stress. NONE does not get
    credit for a move it did not flag. Fail-closed assessments caused by missing
    evidence remain UNRESOLVED rather than being rewarded for market noise.
    """
    if market_outcome is None:
        return IntelligenceOutcomeAssessment(
            IntelligenceOutcomeClass.UNRESOLVED, 0.0, decision_changed,
            "Insufficient forward price path to verify the assessment.",
        )

    materiality = _materiality(market_outcome, expected_move_bps=expected_move_bps)
    impact = decision_impact.upper()
    warning = warning_state.upper()
    restrictive = impact in {"WAIT", "VETO", "REDUCE", "EXIT", "RECONSIDER", "LOWER_CONFIDENCE"}
    path_stress = max(abs(market_outcome.max_adverse_excursion_bps), abs(market_outcome.max_favorable_excursion_bps))

    if fail_closed and coverage < 0.70:
        return IntelligenceOutcomeAssessment(
            IntelligenceOutcomeClass.UNRESOLVED,
            materiality,
            decision_changed,
            "Assessment was fail-closed because evidence coverage was incomplete; no predictive credit assigned.",
        )

    if decision_changed and avoided_adverse_move and restrictive and materiality >= 0.55:
        return IntelligenceOutcomeAssessment(
            IntelligenceOutcomeClass.PREVENTED_LOSS,
            materiality,
            True,
            "Restrictive intelligence changed the capital decision before a material adverse path.",
        )

    if decision_changed:
        return IntelligenceOutcomeAssessment(
            IntelligenceOutcomeClass.DECISION_CHANGING,
            materiality,
            True,
            "Assessment materially changed the downstream decision; market outcome is recorded separately from decision quality.",
        )

    if restrictive:
        if path_stress <= false_alarm_max_move_bps and materiality < 0.35:
            return IntelligenceOutcomeAssessment(
                IntelligenceOutcomeClass.FALSE_ALARM,
                materiality,
                False,
                "Restrictive warning was not followed by a material market move within the evaluation horizon.",
            )
        if materiality >= 0.55 and warning in {"ANOMALY", "BUILDING_PRESSURE", "PRE_CRISIS", "EVENT"}:
            return IntelligenceOutcomeAssessment(
                IntelligenceOutcomeClass.USEFUL_EARLY_SIGNAL,
                materiality,
                False,
                "Material market stress followed a pre-existing restrictive intelligence warning.",
            )
        if materiality >= 0.55:
            return IntelligenceOutcomeAssessment(
                IntelligenceOutcomeClass.CONFIRMED_LATE,
                materiality,
                False,
                "Restrictive assessment was directionally relevant, but did not carry a strong early-warning state.",
            )
        return IntelligenceOutcomeAssessment(
            IntelligenceOutcomeClass.NON_MATERIAL,
            materiality,
            False,
            "Assessment did not correspond to a sufficiently material market outcome in this horizon.",
        )

    if impact == "NONE" and materiality >= 0.80 and confidence >= 0.65 and coverage >= 0.70:
        return IntelligenceOutcomeAssessment(
            IntelligenceOutcomeClass.MISSED_OPPORTUNITY,
            materiality,
            False,
            "A material market move occurred while sufficiently covered intelligence remained non-restrictive/non-alerting.",
        )

    return IntelligenceOutcomeAssessment(
        IntelligenceOutcomeClass.NON_MATERIAL,
        materiality,
        False,
        "No material intelligence/outcome relationship was established for this horizon.",
    )
