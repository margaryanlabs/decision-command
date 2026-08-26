from __future__ import annotations

from dataclasses import dataclass
from statistics import mean
from typing import Iterable


HYPOTHESIS_MEMORY_VERSION = "hypothesis-memory-v1"


@dataclass(frozen=True, slots=True)
class HypothesisOutcomeAssociation:
    hypothesis_id: str
    status: str
    posterior_score: float
    coverage: float
    outcome_classification: str
    materiality: float
    association_label: str


@dataclass(frozen=True, slots=True)
class HypothesisPerformance:
    hypothesis_key: str
    n: int
    useful_support_rate: float | None
    false_alarm_rate: float | None
    material_outcome_rate: float | None
    mean_materiality: float | None
    observed_prior: float | None
    suggested_prior: float | None


USEFUL={"USEFUL_EARLY_SIGNAL","CONFIRMED_LATE","DECISION_CHANGING","PREVENTED_LOSS"}
MATERIAL={*USEFUL,"MISSED_OPPORTUNITY"}


def classify_hypothesis_association(
    *,
    hypothesis_id: str,
    status: str,
    posterior_score: float,
    coverage: float,
    outcome_classification: str,
    materiality: float,
) -> HypothesisOutcomeAssociation:
    status=status.upper(); outcome=outcome_classification.upper()
    if coverage < 0.55 or outcome == "UNRESOLVED":
        label="INCONCLUSIVE"
    elif status == "SUPPORTED" and posterior_score >= 0.62:
        if outcome in USEFUL and materiality >= 0.45:
            label="SUPPORTED_WITH_USEFUL_OUTCOME"
        elif outcome == "FALSE_ALARM":
            label="SUPPORTED_WITH_FALSE_ALARM"
        else:
            label="INCONCLUSIVE"
    elif status in {"CONTESTED","WEAKENING"} and outcome in MATERIAL and materiality >= 0.55:
        label="CONTESTED_WITH_MATERIAL_OUTCOME"
    elif status == "REJECTED" and outcome in MATERIAL and materiality >= 0.55:
        label="REJECTED_WITH_MATERIAL_OUTCOME"
    else:
        label="INCONCLUSIVE"
    return HypothesisOutcomeAssociation(
        hypothesis_id=hypothesis_id,status=status,posterior_score=max(0,min(1,posterior_score)),
        coverage=max(0,min(1,coverage)),outcome_classification=outcome,
        materiality=max(0,min(1,materiality)),association_label=label,
    )


def summarize_hypothesis_performance(
    hypothesis_key: str,
    rows: Iterable[HypothesisOutcomeAssociation],
    *,
    current_prior: float,
    minimum_sample: int = 30,
    max_prior_shift: float = 0.12,
) -> HypothesisPerformance:
    sample=list(rows); n=len(sample)
    if n < minimum_sample:
        return HypothesisPerformance(hypothesis_key,n,None,None,None,None,current_prior,None)
    useful=sum(r.association_label=="SUPPORTED_WITH_USEFUL_OUTCOME" for r in sample)/n
    false=sum(r.association_label=="SUPPORTED_WITH_FALSE_ALARM" for r in sample)/n
    material=sum(r.outcome_classification in MATERIAL for r in sample)/n
    avg=mean(r.materiality for r in sample)
    # Conservative descriptive prior suggestion. It cannot move more than
    # max_prior_shift from the template prior and is never auto-promoted here.
    signal=(useful-false)*0.35 + (material-0.5)*0.10
    suggested=max(0.10,min(0.90,current_prior+max(-max_prior_shift,min(max_prior_shift,signal))))
    return HypothesisPerformance(
        hypothesis_key,n,round(useful,4),round(false,4),round(material,4),round(avg,4),
        round(current_prior,4),round(suggested,4),
    )
