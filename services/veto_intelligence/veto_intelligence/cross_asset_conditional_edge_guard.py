from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from .cross_asset_conditional_residuals import ConditionalResidualDistribution
from .cross_asset_residual_distribution import ResidualEdgeAssessment, assess_residual_edge


@dataclass(frozen=True)
class ConditionalEdgeThresholds:
    min_confidence: Decimal
    min_continuation_probability: Decimal
    max_reversal_probability: Decimal
    min_net_p50_bps: Decimal


_THRESHOLDS: dict[str, ConditionalEdgeThresholds] = {
    "EXACT": ConditionalEdgeThresholds(Decimal("0.55"), Decimal("0.55"), Decimal("0.35"), Decimal("1.0")),
    "DROP_IMPULSE": ConditionalEdgeThresholds(Decimal("0.58"), Decimal("0.58"), Decimal("0.32"), Decimal("1.5")),
    "DROP_SESSION_IMPULSE": ConditionalEdgeThresholds(Decimal("0.62"), Decimal("0.62"), Decimal("0.28"), Decimal("2.0")),
    "DROP_LIQUIDITY_SESSION_IMPULSE": ConditionalEdgeThresholds(Decimal("0.66"), Decimal("0.66"), Decimal("0.24"), Decimal("2.5")),
    "EVENT_ONLY": ConditionalEdgeThresholds(Decimal("0.70"), Decimal("0.70"), Decimal("0.20"), Decimal("3.0")),
    "GLOBAL_BACKOFF": ConditionalEdgeThresholds(Decimal("1.01"), Decimal("1.00"), Decimal("0.00"), Decimal("999")),
}


def assess_conditional_residual_edge(
    conditional: ConditionalResidualDistribution,
    *,
    execution_cost_bps: Decimal,
) -> ResidualEdgeAssessment:
    """Require increasingly stronger residual evidence as conditional precision degrades."""
    thresholds = _THRESHOLDS.get(conditional.selected_scope)
    if thresholds is None or conditional.selected_scope == "GLOBAL_BACKOFF":
        dist = conditional.distribution
        return ResidualEdgeAssessment(
            "INSUFFICIENT",
            dist.p50_bps,
            dist.p10_bps,
            execution_cost_bps,
            dist.p50_bps - execution_cost_bps,
            dist.p10_bps - execution_cost_bps,
            dist.continuation_probability,
            dist.reversal_probability,
            Decimal("0"),
            "global/unrecognized conditional backoff cannot establish trade-grade residual edge",
        )

    return assess_residual_edge(
        conditional.distribution,
        execution_cost_bps=execution_cost_bps,
        min_confidence=thresholds.min_confidence,
        min_continuation_probability=thresholds.min_continuation_probability,
        max_reversal_probability=thresholds.max_reversal_probability,
        min_net_p50_bps=thresholds.min_net_p50_bps,
    )
