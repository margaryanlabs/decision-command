from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

MultiplicityState = Literal["PASS", "WATCH", "BLOCK"]


@dataclass(frozen=True)
class ExperimentHypothesis:
    experiment_id: str
    family_id: str
    p_value: Decimal
    effect_bps: Decimal
    sample_size: int


@dataclass(frozen=True)
class HypothesisDecision:
    experiment_id: str
    raw_p_value: Decimal
    bh_threshold: Decimal
    fdr_passed: bool
    effect_bps: Decimal
    sample_size: int


@dataclass(frozen=True)
class MultiplicityAssessment:
    state: MultiplicityState
    family_id: str
    total_hypotheses: int
    discoveries: int
    discovery_fraction: Decimal
    alpha: Decimal
    experiment_budget: int
    budget_utilization: Decimal
    decisions: tuple[HypothesisDecision, ...]
    reason: str


def assess_experiment_multiplicity(
    hypotheses: Sequence[ExperimentHypothesis],
    *,
    alpha: Decimal = Decimal("0.05"),
    experiment_budget: int = 24,
    min_effect_bps: Decimal = Decimal("0.50"),
    min_sample_size: int = 30,
) -> MultiplicityAssessment:
    """Control false discoveries inside one registered experiment family.

    Uses Benjamini-Hochberg FDR control. The family must be explicit and bounded before
    evaluation; over-budget families fail closed to prevent search-until-significance.
    Thin or immaterial hypotheses cannot become discoveries even if p-values look small.
    """
    if not hypotheses:
        return MultiplicityAssessment(
            "BLOCK", "", 0, 0, Decimal("0"), alpha, experiment_budget, Decimal("0"), (),
            "empty experiment family cannot support multiplicity-controlled discovery",
        )

    family_ids = {h.family_id for h in hypotheses}
    if len(family_ids) != 1:
        return MultiplicityAssessment(
            "BLOCK", "MIXED", len(hypotheses), 0, Decimal("0"), alpha, experiment_budget,
            Decimal(len(hypotheses)) / Decimal(max(1, experiment_budget)), (),
            "hypotheses from different experiment families must not share one FDR calculation",
        )
    family_id = next(iter(family_ids))
    m = len(hypotheses)
    utilization = Decimal(m) / Decimal(max(1, experiment_budget))
    if m > experiment_budget:
        return MultiplicityAssessment(
            "BLOCK", family_id, m, 0, Decimal("0"), alpha, experiment_budget, utilization, (),
            "registered experiment family exceeded its hypothesis budget; search-until-significance is blocked",
        )

    ranked = sorted(hypotheses, key=lambda h: (Decimal(h.p_value), h.experiment_id))
    cutoff_rank = 0
    for idx, h in enumerate(ranked, start=1):
        threshold = alpha * Decimal(idx) / Decimal(m)
        materially_eligible = h.sample_size >= min_sample_size and abs(Decimal(h.effect_bps)) >= min_effect_bps
        if Decimal(h.p_value) <= threshold and materially_eligible:
            cutoff_rank = idx

    decisions: list[HypothesisDecision] = []
    discovery_ids = {h.experiment_id for h in ranked[:cutoff_rank]} if cutoff_rank else set()
    for idx, h in enumerate(ranked, start=1):
        threshold = alpha * Decimal(idx) / Decimal(m)
        fdr_passed = (
            h.experiment_id in discovery_ids
            and h.sample_size >= min_sample_size
            and abs(Decimal(h.effect_bps)) >= min_effect_bps
        )
        decisions.append(
            HypothesisDecision(
                h.experiment_id,
                Decimal(h.p_value),
                threshold,
                fdr_passed,
                Decimal(h.effect_bps),
                h.sample_size,
            )
        )

    discoveries = sum(1 for d in decisions if d.fdr_passed)
    fraction = Decimal(discoveries) / Decimal(m)
    if discoveries == 0:
        state: MultiplicityState = "BLOCK"
        reason = "no hypothesis survives family-level FDR, effect-size, and sample-depth requirements"
    elif utilization > Decimal("0.75"):
        state = "WATCH"
        reason = "discoveries survive FDR but the registered experiment family is close to its search budget"
    else:
        state = "PASS"
        reason = "at least one material hypothesis survives registered family-level Benjamini-Hochberg FDR control"

    return MultiplicityAssessment(
        state, family_id, m, discoveries, fraction, alpha, experiment_budget, utilization,
        tuple(decisions), reason,
    )
