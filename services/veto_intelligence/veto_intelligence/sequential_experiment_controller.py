from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ExperimentAction = Literal["CONTINUE", "STOP_REJECT", "STOP_PROMOTE_SHADOW", "PAUSE"]


@dataclass(frozen=True)
class ChallengerEvidence:
    challenger_id: str
    posterior_superiority: Decimal
    posterior_material_gain: Decimal
    paired_samples: int
    mean_gain_bps: Decimal
    status: str


@dataclass(frozen=True)
class ExperimentDecision:
    action: ExperimentAction
    challenger_id: str | None
    challenger_allocation: Decimal
    incumbent_allocation: Decimal
    reason: str


def _adjusted_promotion_threshold(base: Decimal, family_size: int) -> Decimal:
    # Conservative multiplicity control for concurrent SHADOW experiments.
    # The more challengers tested in one family, the stronger the posterior
    # evidence required for promotion. This is not a p-value conversion; it is
    # a simple governance guard against winner's-curse/multiple-testing effects.
    extra = Decimal(max(family_size - 1, 0)) * Decimal("0.005")
    return min(Decimal("0.999"), base + extra)


def decide_sequential_experiment(
    challengers: Sequence[ChallengerEvidence],
    *,
    min_pairs: int = 30,
    promotion_posterior: Decimal = Decimal("0.975"),
    material_gain_posterior: Decimal = Decimal("0.90"),
    reject_posterior: Decimal = Decimal("0.10"),
    min_material_gain_bps: Decimal = Decimal("0.50"),
    max_total_challenger_allocation: Decimal = Decimal("0.20"),
) -> ExperimentDecision:
    active = [c for c in challengers if c.status not in {"REJECTED", "PROMOTED"}]
    if not active:
        return ExperimentDecision("PAUSE", None, Decimal("0"), Decimal("1"), "no active challenger")

    family_size = len(active)
    promote_threshold = _adjusted_promotion_threshold(promotion_posterior, family_size)

    # Early rejection is allowed once a minimum paired sample exists.
    rejectable = [
        c for c in active
        if c.paired_samples >= min_pairs
        and c.posterior_superiority <= reject_posterior
    ]
    if rejectable:
        worst = min(rejectable, key=lambda c: (c.posterior_superiority, c.mean_gain_bps))
        return ExperimentDecision("STOP_REJECT", worst.challenger_id, Decimal("0"), Decimal("1"), "paired evidence strongly disfavors challenger")

    promotable = [
        c for c in active
        if c.paired_samples >= min_pairs
        and c.posterior_superiority >= promote_threshold
        and c.posterior_material_gain >= material_gain_posterior
        and c.mean_gain_bps >= min_material_gain_bps
    ]
    if promotable:
        best = max(promotable, key=lambda c: (c.posterior_material_gain, c.posterior_superiority, c.mean_gain_bps, c.paired_samples))
        return ExperimentDecision("STOP_PROMOTE_SHADOW", best.challenger_id, Decimal("0"), Decimal("1"), "challenger passed multiplicity-adjusted paired Bayesian stopping rule")

    # Continue with bounded exploration; share challenger allocation across the
    # active family so parallel tests cannot consume unbounded SHADOW traffic.
    ranked = sorted(active, key=lambda c: (c.posterior_superiority, c.posterior_material_gain, c.mean_gain_bps), reverse=True)
    best = ranked[0]
    per_challenger_cap = max_total_challenger_allocation / Decimal(max(family_size, 1))
    adaptive = min(per_challenger_cap, Decimal("0.10"))
    if best.paired_samples < min_pairs:
        adaptive = min(adaptive, Decimal("0.05"))
    incumbent = Decimal("1") - adaptive
    return ExperimentDecision("CONTINUE", best.challenger_id, adaptive, incumbent, "continue bounded paired SHADOW experiment")
