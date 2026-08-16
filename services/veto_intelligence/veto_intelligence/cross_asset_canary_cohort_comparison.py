from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from statistics import mean
from typing import Iterable


class CohortVerdict(str, Enum):
    IMPROVED = "IMPROVED"
    NEUTRAL = "NEUTRAL"
    DEGRADED = "DEGRADED"
    INSUFFICIENT = "INSUFFICIENT"
    CONTAMINATED = "CONTAMINATED"


@dataclass(frozen=True)
class CohortObservation:
    episode_id: str
    window_id: str
    cohort: str  # CONTROL or CANARY
    net_edge_bps: float
    execution_cost_bps: float
    loss_bps: float
    market_regime: str
    context_key: str


@dataclass(frozen=True)
class CohortComparison:
    verdict: CohortVerdict
    paired_windows: int
    control_edge_bps: float
    canary_edge_bps: float
    incremental_edge_bps: float
    incremental_cost_bps: float
    incremental_loss_bps: float
    reason: str


def compare_parallel_cohorts(
    observations: Iterable[CohortObservation],
    *,
    min_paired_windows: int = 6,
    min_material_edge_bps: float = 0.75,
    max_incremental_cost_bps: float = 1.5,
    max_incremental_loss_bps: float = 2.0,
) -> CohortComparison:
    rows = list(observations)
    episode_ids = [r.episode_id for r in rows]
    if len(set(episode_ids)) != len(episode_ids):
        return CohortComparison(CohortVerdict.CONTAMINATED, 0, 0, 0, 0, 0, 0, "duplicate episode ids")

    grouped: dict[tuple[str, str, str], dict[str, CohortObservation]] = {}
    for row in rows:
        key = (row.window_id, row.market_regime, row.context_key)
        grouped.setdefault(key, {})[row.cohort.upper()] = row

    pairs = [v for v in grouped.values() if "CONTROL" in v and "CANARY" in v]
    if len(pairs) < min_paired_windows:
        return CohortComparison(CohortVerdict.INSUFFICIENT, len(pairs), 0, 0, 0, 0, 0, "insufficient paired windows")

    control_edge = mean(p["CONTROL"].net_edge_bps for p in pairs)
    canary_edge = mean(p["CANARY"].net_edge_bps for p in pairs)
    incremental_edge = canary_edge - control_edge
    incremental_cost = mean(p["CANARY"].execution_cost_bps - p["CONTROL"].execution_cost_bps for p in pairs)
    incremental_loss = mean(p["CANARY"].loss_bps - p["CONTROL"].loss_bps for p in pairs)

    if incremental_cost > max_incremental_cost_bps:
        verdict = CohortVerdict.DEGRADED
        reason = "canary execution cost materially worse than parallel control"
    elif incremental_loss > max_incremental_loss_bps:
        verdict = CohortVerdict.DEGRADED
        reason = "canary loss materially worse than parallel control"
    elif incremental_edge >= min_material_edge_bps:
        verdict = CohortVerdict.IMPROVED
        reason = "canary materially outperformed parallel control"
    elif incremental_edge <= -min_material_edge_bps:
        verdict = CohortVerdict.DEGRADED
        reason = "canary materially underperformed parallel control"
    else:
        verdict = CohortVerdict.NEUTRAL
        reason = "no material canary effect versus parallel control"

    return CohortComparison(
        verdict=verdict,
        paired_windows=len(pairs),
        control_edge_bps=control_edge,
        canary_edge_bps=canary_edge,
        incremental_edge_bps=incremental_edge,
        incremental_cost_bps=incremental_cost,
        incremental_loss_bps=incremental_loss,
        reason=reason,
    )
