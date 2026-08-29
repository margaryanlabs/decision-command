from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from statistics import fmean
from typing import Iterable, Mapping


FACTOR_ATTRIBUTION_VERSION = "factor-attribution-v2-paper-research"
PENALTY_FACTORS = frozenset({"liquidity_penalty", "event_penalty", "portfolio_penalty"})


class FactorHealth(StrEnum):
    EDGE_CREATING = "EDGE_CREATING"
    NEUTRAL = "NEUTRAL"
    EDGE_DESTROYING = "EDGE_DESTROYING"
    INSUFFICIENT = "INSUFFICIENT"


@dataclass(frozen=True, slots=True)
class FactorSample:
    factor: str
    signed_contribution: float
    realized_net_edge_bps: float
    market_regime: str
    strategy_id: str


@dataclass(frozen=True, slots=True)
class FactorAttribution:
    factor: str
    market_regime: str
    strategy_id: str
    n: int
    mean_signed_contribution: float
    mean_realized_net_edge_bps: float
    aligned_edge_bps: float
    adverse_edge_bps: float
    directional_accuracy: float
    health: FactorHealth
    evidence_class: str = "PAPER_EXECUTION_EVIDENCE"
    grants_execution_authority: bool = False
    version: str = FACTOR_ATTRIBUTION_VERSION


def signed_factor_contributions(factors: Mapping[str, object]) -> dict[str, float]:
    """Convert admission factor scores into signed decision contributions.

    Directional factors are already trade-direction adjusted by Admission. Penalty
    factors are stored as positive magnitudes but reduce the admission score, so
    they are negated here before attribution.
    """
    out: dict[str, float] = {}
    for raw_name, raw_value in factors.items():
        name = str(raw_name).strip()
        if not name or isinstance(raw_value, bool):
            continue
        try:
            value = float(raw_value)
        except (TypeError, ValueError):
            continue
        if not (-1_000_000.0 < value < 1_000_000.0):
            continue
        out[name] = -value if name in PENALTY_FACTORS else value
    return out


def build_factor_samples(
    *,
    factors: Mapping[str, object],
    realized_net_edge_bps: float,
    market_regime: str,
    strategy_id: str,
) -> tuple[FactorSample, ...]:
    if not strategy_id.strip():
        raise ValueError("strategy_id is required")
    if not market_regime.strip():
        raise ValueError("market_regime is required")
    realized = float(realized_net_edge_bps)
    contributions = signed_factor_contributions(factors)
    return tuple(
        FactorSample(name, contribution, realized, market_regime, strategy_id)
        for name, contribution in sorted(contributions.items())
    )


def summarize_factor_samples(
    samples: Iterable[FactorSample],
    *,
    minimum_sample: int = 40,
    minimum_directional_accuracy: float = 0.55,
    minimum_aligned_edge_bps: float = 0.25,
) -> FactorAttribution:
    rows = tuple(samples)
    if not rows:
        raise ValueError("at least one factor sample is required")
    if minimum_sample <= 0:
        raise ValueError("minimum_sample must be positive")
    if not 0.5 <= minimum_directional_accuracy <= 1.0:
        raise ValueError("minimum_directional_accuracy must be within 0.5..1")
    if minimum_aligned_edge_bps < 0:
        raise ValueError("minimum_aligned_edge_bps cannot be negative")

    first = rows[0]
    identity = (first.factor, first.market_regime, first.strategy_id)
    if any((row.factor, row.market_regime, row.strategy_id) != identity for row in rows[1:]):
        raise ValueError("all samples must belong to one factor/regime/strategy segment")

    aligned = tuple(row for row in rows if row.signed_contribution * row.realized_net_edge_bps > 0)
    adverse = tuple(row for row in rows if row.signed_contribution * row.realized_net_edge_bps < 0)
    directional_accuracy = len(aligned) / len(rows)
    aligned_edge = fmean(abs(row.realized_net_edge_bps) for row in aligned) if aligned else 0.0
    adverse_edge = fmean(abs(row.realized_net_edge_bps) for row in adverse) if adverse else 0.0

    if len(rows) < minimum_sample:
        health = FactorHealth.INSUFFICIENT
    elif (
        directional_accuracy >= minimum_directional_accuracy
        and aligned_edge >= minimum_aligned_edge_bps
    ):
        health = FactorHealth.EDGE_CREATING
    elif (
        directional_accuracy <= 1.0 - minimum_directional_accuracy
        and adverse_edge >= minimum_aligned_edge_bps
    ):
        health = FactorHealth.EDGE_DESTROYING
    else:
        health = FactorHealth.NEUTRAL

    return FactorAttribution(
        factor=first.factor,
        market_regime=first.market_regime,
        strategy_id=first.strategy_id,
        n=len(rows),
        mean_signed_contribution=round(fmean(row.signed_contribution for row in rows), 6),
        mean_realized_net_edge_bps=round(fmean(row.realized_net_edge_bps for row in rows), 6),
        aligned_edge_bps=round(aligned_edge, 6),
        adverse_edge_bps=round(adverse_edge, 6),
        directional_accuracy=round(directional_accuracy, 6),
        health=health,
        grants_execution_authority=False,
    )
