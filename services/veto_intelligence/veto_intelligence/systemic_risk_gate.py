from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable

from .cross_asset_dependency_graph import PropagatedImpact


class SystemicRiskAction(StrEnum):
    ALLOW = "ALLOW"
    REDUCE = "REDUCE"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class SystemicRiskVerdict:
    asset: str
    action: SystemicRiskAction
    risk_multiplier: Decimal
    adverse_impact: Decimal
    reason_codes: tuple[str, ...]


def evaluate_systemic_risk(
    *,
    asset: str,
    impacts: Iterable[PropagatedImpact],
    reduce_threshold: Decimal = Decimal("0.35"),
    block_threshold: Decimal = Decimal("0.70"),
) -> SystemicRiskVerdict:
    if not asset:
        raise ValueError("asset is required")
    if reduce_threshold <= 0 or block_threshold <= reduce_threshold:
        raise ValueError("invalid systemic risk thresholds")

    rows = [row for row in impacts if row.node == asset and row.impact < 0]
    if not rows:
        return SystemicRiskVerdict(asset, SystemicRiskAction.ALLOW, Decimal("1"), Decimal("0"), ())

    adverse = max((abs(row.impact) for row in rows), default=Decimal("0"))
    reasons: list[str] = []
    if any(row.depth >= 2 for row in rows):
        reasons.append("SECOND_ORDER_CONTAGION")
    if adverse >= block_threshold:
        reasons.append("SYSTEMIC_ADVERSE_SHOCK_BLOCK")
        return SystemicRiskVerdict(asset, SystemicRiskAction.BLOCK, Decimal("0"), adverse, tuple(reasons))
    if adverse >= reduce_threshold:
        reasons.append("SYSTEMIC_ADVERSE_SHOCK_REDUCE")
        multiplier = max(Decimal("0.25"), Decimal("1") - adverse)
        return SystemicRiskVerdict(asset, SystemicRiskAction.REDUCE, multiplier, adverse, tuple(reasons))
    return SystemicRiskVerdict(asset, SystemicRiskAction.ALLOW, Decimal("1"), adverse, tuple(reasons))
