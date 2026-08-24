from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable


class PortfolioThesisAction(StrEnum):
    ALLOW = "ALLOW"
    REDUCE = "REDUCE"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class ThesisExposure:
    position_id: str
    asset: str
    gross_risk: Decimal
    thesis_tags: frozenset[str]


@dataclass(frozen=True)
class ThesisCluster:
    tag: str
    position_ids: tuple[str, ...]
    assets: tuple[str, ...]
    gross_risk: Decimal
    fraction_of_portfolio_risk: Decimal


@dataclass(frozen=True)
class PortfolioThesisAssessment:
    action: PortfolioThesisAction
    risk_multiplier: Decimal
    clusters: tuple[ThesisCluster, ...]
    reason_codes: tuple[str, ...]


def assess_portfolio_thesis_risk(
    exposures: Iterable[ThesisExposure],
    *,
    reduce_threshold: Decimal = Decimal("0.45"),
    block_threshold: Decimal = Decimal("0.70"),
    reduce_multiplier: Decimal = Decimal("0.50"),
) -> PortfolioThesisAssessment:
    rows = tuple(exposures)
    if not rows:
        return PortfolioThesisAssessment(PortfolioThesisAction.ALLOW, Decimal("1"), (), ())
    if not (Decimal("0") < reduce_threshold < block_threshold <= Decimal("1")):
        raise ValueError("invalid thesis concentration thresholds")
    if not (Decimal("0") < reduce_multiplier < Decimal("1")):
        raise ValueError("reduce_multiplier must be within (0,1)")
    seen: set[str] = set()
    for row in rows:
        if row.position_id in seen:
            raise ValueError("duplicate position_id")
        seen.add(row.position_id)
        if row.gross_risk <= 0:
            raise ValueError("gross_risk must be positive")
        if not row.thesis_tags:
            raise ValueError("thesis_tags must not be empty")

    total_risk = sum((row.gross_risk for row in rows), Decimal("0"))
    by_tag: dict[str, list[ThesisExposure]] = {}
    for row in rows:
        for tag in row.thesis_tags:
            by_tag.setdefault(tag, []).append(row)

    clusters: list[ThesisCluster] = []
    for tag, members in sorted(by_tag.items()):
        cluster_risk = sum((row.gross_risk for row in members), Decimal("0"))
        clusters.append(
            ThesisCluster(
                tag=tag,
                position_ids=tuple(sorted(row.position_id for row in members)),
                assets=tuple(sorted({row.asset for row in members})),
                gross_risk=cluster_risk,
                fraction_of_portfolio_risk=cluster_risk / total_risk,
            )
        )

    worst = max(clusters, key=lambda row: row.fraction_of_portfolio_risk)
    if worst.fraction_of_portfolio_risk >= block_threshold:
        return PortfolioThesisAssessment(
            PortfolioThesisAction.BLOCK,
            Decimal("0"),
            tuple(clusters),
            ("THESIS_CLUSTER_CONCENTRATION_BLOCK", worst.tag),
        )
    if worst.fraction_of_portfolio_risk >= reduce_threshold:
        return PortfolioThesisAssessment(
            PortfolioThesisAction.REDUCE,
            reduce_multiplier,
            tuple(clusters),
            ("THESIS_CLUSTER_CONCENTRATION_REDUCE", worst.tag),
        )
    return PortfolioThesisAssessment(PortfolioThesisAction.ALLOW, Decimal("1"), tuple(clusters), ())
