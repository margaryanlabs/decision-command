from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable


class FactorHealth(StrEnum):
    EDGE_CREATING = "EDGE_CREATING"
    NEUTRAL = "NEUTRAL"
    EDGE_DESTROYING = "EDGE_DESTROYING"
    INSUFFICIENT = "INSUFFICIENT"


@dataclass(frozen=True)
class FactorContribution:
    decision_id: str
    factor: str
    score: Decimal
    signed_contribution: Decimal
    realized_net_bps: Decimal
    regime: str
    asset: str


@dataclass(frozen=True)
class FactorAttribution:
    factor: str
    n: int
    mean_signed_contribution: Decimal
    mean_realized_net_bps: Decimal
    aligned_edge_bps: Decimal
    adverse_edge_bps: Decimal
    directional_accuracy: Decimal
    health: FactorHealth


@dataclass(frozen=True)
class DecisionQualityDecomposition:
    factors: tuple[FactorAttribution, ...]
    strongest_edge_factor: str | None
    weakest_edge_factor: str | None
    edge_creating_count: int
    edge_destroying_count: int


def _mean(values: Iterable[Decimal]) -> Decimal:
    rows = tuple(values)
    return sum(rows, Decimal("0")) / Decimal(len(rows)) if rows else Decimal("0")


def attribute_decision_factors(
    contributions: Iterable[FactorContribution],
    *,
    minimum_n: int = 30,
    minimum_directional_accuracy: Decimal = Decimal("0.55"),
    minimum_aligned_edge_bps: Decimal = Decimal("0.25"),
) -> DecisionQualityDecomposition:
    rows = tuple(contributions)
    if not rows:
        raise ValueError("at least one factor contribution is required")
    if minimum_n <= 0:
        raise ValueError("minimum_n must be positive")

    grouped: list[FactorAttribution] = []
    for factor in sorted({row.factor for row in rows}):
        selected = tuple(row for row in rows if row.factor == factor)
        aligned = tuple(row for row in selected if row.signed_contribution * row.realized_net_bps > 0)
        adverse = tuple(row for row in selected if row.signed_contribution * row.realized_net_bps < 0)
        directional_accuracy = Decimal(len(aligned)) / Decimal(len(selected))
        aligned_edge = _mean(abs(row.realized_net_bps) for row in aligned)
        adverse_edge = _mean(abs(row.realized_net_bps) for row in adverse)

        if len(selected) < minimum_n:
            health = FactorHealth.INSUFFICIENT
        elif directional_accuracy >= minimum_directional_accuracy and aligned_edge >= minimum_aligned_edge_bps:
            health = FactorHealth.EDGE_CREATING
        elif directional_accuracy <= Decimal("1") - minimum_directional_accuracy and adverse_edge >= minimum_aligned_edge_bps:
            health = FactorHealth.EDGE_DESTROYING
        else:
            health = FactorHealth.NEUTRAL

        grouped.append(
            FactorAttribution(
                factor=factor,
                n=len(selected),
                mean_signed_contribution=_mean(row.signed_contribution for row in selected),
                mean_realized_net_bps=_mean(row.realized_net_bps for row in selected),
                aligned_edge_bps=aligned_edge,
                adverse_edge_bps=adverse_edge,
                directional_accuracy=directional_accuracy,
                health=health,
            )
        )

    eligible = [row for row in grouped if row.health is not FactorHealth.INSUFFICIENT]
    strongest = max(eligible, key=lambda row: (row.directional_accuracy, row.aligned_edge_bps)).factor if eligible else None
    weakest = min(eligible, key=lambda row: (row.directional_accuracy, -row.adverse_edge_bps)).factor if eligible else None
    return DecisionQualityDecomposition(
        factors=tuple(grouped),
        strongest_edge_factor=strongest,
        weakest_edge_factor=weakest,
        edge_creating_count=sum(1 for row in grouped if row.health is FactorHealth.EDGE_CREATING),
        edge_destroying_count=sum(1 for row in grouped if row.health is FactorHealth.EDGE_DESTROYING),
    )
