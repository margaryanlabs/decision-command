from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import erf, sqrt
from typing import Literal, Sequence

Decision = Literal["INSUFFICIENT", "REJECT", "WATCH", "PROMOTE_SHADOW"]


@dataclass(frozen=True)
class PairedShadowEpisode:
    incumbent_return_bps: Decimal
    challenger_return_bps: Decimal

    @property
    def delta_bps(self) -> Decimal:
        return self.challenger_return_bps - self.incumbent_return_bps


@dataclass(frozen=True)
class ChallengerComparison:
    pairs: int
    mean_delta_bps: Decimal
    std_delta_bps: Decimal
    posterior_prob_better: Decimal
    posterior_prob_materially_better: Decimal
    decision: Decision
    reason: str


def _normal_cdf(x: float) -> float:
    return 0.5 * (1.0 + erf(x / sqrt(2.0)))


def compare_challenger(
    episodes: Sequence[PairedShadowEpisode],
    *,
    min_pairs: int = 30,
    material_edge_bps: Decimal = Decimal("0.5"),
    reject_threshold: Decimal = Decimal("0.15"),
    promote_threshold: Decimal = Decimal("0.90"),
    strong_promote_threshold: Decimal = Decimal("0.95"),
) -> ChallengerComparison:
    if len(episodes) < min_pairs:
        return ChallengerComparison(len(episodes), Decimal("0"), Decimal("0"), Decimal("0.5"), Decimal("0.5"), "INSUFFICIENT", "not enough paired SHADOW evidence")

    deltas = [ep.delta_bps for ep in episodes]
    n = len(deltas)
    mean = sum(deltas, Decimal("0")) / Decimal(n)
    if n > 1:
        var = sum((d - mean) ** 2 for d in deltas) / Decimal(n - 1)
        std = var.sqrt()
    else:
        std = Decimal("0")

    # Weakly-informative normal approximation on the paired mean. Pairing matters:
    # both policies are evaluated on the same SHADOW episode/context, which removes
    # much of the market-path noise that would pollute unpaired comparisons.
    se = std / Decimal(str(sqrt(n))) if std > 0 else Decimal("0.000001")
    z_better = float(mean / se)
    z_material = float((mean - material_edge_bps) / se)
    p_better = Decimal(str(_normal_cdf(z_better)))
    p_material = Decimal(str(_normal_cdf(z_material)))

    if p_better <= reject_threshold or mean <= 0:
        return ChallengerComparison(n, mean, std, p_better, p_material, "REJECT", "paired posterior does not support challenger superiority")
    if p_better >= strong_promote_threshold and p_material >= promote_threshold:
        return ChallengerComparison(n, mean, std, p_better, p_material, "PROMOTE_SHADOW", "challenger has strong paired posterior evidence and material improvement")
    return ChallengerComparison(n, mean, std, p_better, p_material, "WATCH", "challenger remains in bounded SHADOW evaluation")
