from __future__ import annotations

from dataclasses import dataclass
from math import isfinite


HYPOTHESIS_SHADOW_VERSION="hypothesis-shadow-v1"


@dataclass(frozen=True,slots=True)
class ShadowComparison:
    baseline_prior: float
    challenger_prior: float
    observed_posterior: float
    challenger_posterior: float
    evaluation_target: float | None
    baseline_brier: float | None
    challenger_brier: float | None
    delta_brier: float | None


def _clip(p:float)->float:
    return max(0.001,min(0.999,float(p)))


def _odds(p:float)->float:
    p=_clip(p)
    return p/(1-p)


def replay_with_prior(*,baseline_prior:float,challenger_prior:float,observed_posterior:float)->float:
    """Replay the same implied evidence likelihood under a different prior.

    Production posterior / production prior yields an implied likelihood ratio.
    Applying that LR to a challenger prior isolates the prior change without
    pretending we can reconstruct unavailable evidence after the fact.
    """
    bp=_clip(baseline_prior); cp=_clip(challenger_prior); post=_clip(observed_posterior)
    likelihood_ratio=_odds(post)/_odds(bp)
    challenger_odds=_odds(cp)*likelihood_ratio
    return challenger_odds/(1+challenger_odds)


def evaluation_target(*,association_label:str,outcome_classification:str,materiality:float)->float|None:
    label=association_label.upper(); outcome=outcome_classification.upper()
    materiality=max(0.0,min(1.0,float(materiality)))
    if label=="SUPPORTED_WITH_USEFUL_OUTCOME" and materiality>=0.45:
        return 1.0
    if label=="SUPPORTED_WITH_FALSE_ALARM":
        return 0.0
    if label in {"CONTESTED_WITH_MATERIAL_OUTCOME","REJECTED_WITH_MATERIAL_OUTCOME"} and materiality>=0.55:
        return 0.0
    if outcome=="UNRESOLVED":
        return None
    return None


def compare_shadow(
    *,baseline_prior:float,challenger_prior:float,observed_posterior:float,
    association_label:str,outcome_classification:str,materiality:float,
)->ShadowComparison:
    challenger_posterior=replay_with_prior(
        baseline_prior=baseline_prior,challenger_prior=challenger_prior,observed_posterior=observed_posterior,
    )
    target=evaluation_target(
        association_label=association_label,outcome_classification=outcome_classification,materiality=materiality,
    )
    if target is None:
        return ShadowComparison(baseline_prior,challenger_prior,observed_posterior,challenger_posterior,None,None,None,None)
    baseline_brier=(float(observed_posterior)-target)**2
    challenger_brier=(challenger_posterior-target)**2
    delta=baseline_brier-challenger_brier
    if not all(isfinite(x) for x in (baseline_brier,challenger_brier,delta)):
        raise ValueError("non-finite shadow score")
    return ShadowComparison(
        round(baseline_prior,6),round(challenger_prior,6),round(observed_posterior,6),round(challenger_posterior,6),
        target,round(baseline_brier,8),round(challenger_brier,8),round(delta,8),
    )
