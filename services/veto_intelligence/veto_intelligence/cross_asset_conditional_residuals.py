from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Mapping, Sequence

from .cross_asset_residual_distribution import (
    ResidualMoveDistribution,
    ResidualMoveSample,
    fit_residual_move_distribution,
)

VolatilityBucket = Literal["LOW", "NORMAL", "HIGH", "EXTREME"]
LiquidityBucket = Literal["THIN", "NORMAL", "DEEP"]
SessionBucket = Literal["ASIA", "EU", "US", "CROSS"]
ImpulseBucket = Literal["SMALL", "MEDIUM", "LARGE", "EXTREME"]


@dataclass(frozen=True)
class ResidualCondition:
    event_type: str
    volatility: VolatilityBucket
    liquidity: LiquidityBucket
    session: SessionBucket
    impulse: ImpulseBucket


@dataclass(frozen=True)
class ConditionalResidualSample:
    condition: ResidualCondition
    outcome: ResidualMoveSample


@dataclass(frozen=True)
class ConditionalResidualDistribution:
    source_asset: str
    target_asset: str
    condition: ResidualCondition
    selected_scope: str
    exact_sample_size: int
    selected_sample_size: int
    backoff_depth: int
    confidence_penalty: Decimal
    distribution: ResidualMoveDistribution
    reason: str


def _matches(sample: ResidualCondition, target: ResidualCondition, depth: int) -> bool:
    # depth 0 = exact; progressively drop the least stable dimensions while preserving
    # event identity for as long as possible. Event type is only relaxed at depth 5.
    if depth <= 4 and sample.event_type != target.event_type:
        return False
    if depth <= 3 and sample.volatility != target.volatility:
        return False
    if depth <= 2 and sample.liquidity != target.liquidity:
        return False
    if depth <= 1 and sample.session != target.session:
        return False
    if depth == 0 and sample.impulse != target.impulse:
        return False
    return True


def fit_conditional_residual_distribution(
    source_asset: str,
    target_asset: str,
    samples: Sequence[ConditionalResidualSample],
    *,
    condition: ResidualCondition,
    min_exact_samples: int = 24,
    min_backoff_samples: int = 32,
) -> ConditionalResidualDistribution:
    """Fit a context-specific residual distribution with conservative hierarchical backoff.

    Sparse exact slices are not trusted. The selector broadens one dimension at a time
    and applies an explicit confidence penalty for every backoff level. This prevents a
    tiny FOMC/EXTREME/THIN/US/LARGE bucket from being treated as statistically precise.
    """
    exact = [s.outcome for s in samples if _matches(s.condition, condition, 0)]
    selected = exact
    depth = 0

    if len(exact) < min_exact_samples:
        selected = []
        for candidate_depth in range(1, 6):
            candidate = [s.outcome for s in samples if _matches(s.condition, condition, candidate_depth)]
            if len(candidate) >= min_backoff_samples:
                selected = candidate
                depth = candidate_depth
                break
        if not selected:
            # Preserve any exact evidence for audit, but its confidence remains insufficient.
            selected = exact
            depth = 0

    base = fit_residual_move_distribution(source_asset, target_asset, selected)
    penalty = max(Decimal("0.25"), Decimal("1") - Decimal(depth) * Decimal("0.15"))
    adjusted = ResidualMoveDistribution(
        base.source_asset,
        base.target_asset,
        base.sample_size,
        base.p10_bps,
        base.p50_bps,
        base.p90_bps,
        base.mean_bps,
        base.continuation_probability,
        base.reversal_probability,
        base.expected_downside_bps,
        base.confidence * penalty,
    )

    scope_names = {
        0: "EXACT",
        1: "DROP_IMPULSE",
        2: "DROP_SESSION_IMPULSE",
        3: "DROP_LIQUIDITY_SESSION_IMPULSE",
        4: "EVENT_ONLY",
        5: "GLOBAL_BACKOFF",
    }
    return ConditionalResidualDistribution(
        source_asset,
        target_asset,
        condition,
        scope_names[depth],
        len(exact),
        len(selected),
        depth,
        penalty,
        adjusted,
        "exact residual slice used" if depth == 0 and len(exact) >= min_exact_samples
        else "sparse conditional slice broadened conservatively with confidence penalty",
    )
