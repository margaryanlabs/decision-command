from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from statistics import mean
from typing import Iterable


class CausalAttributionState(str, Enum):
    IMPROVED = "IMPROVED"
    NEUTRAL = "NEUTRAL"
    DEGRADED = "DEGRADED"
    INSUFFICIENT = "INSUFFICIENT"
    CONTAMINATED = "CONTAMINATED"


@dataclass(frozen=True)
class CohortPeriodObservation:
    window_id: str
    regime: str
    context_key: str
    cohort: str  # CONTROL | CANARY
    period: str  # PRE | POST
    edge_bps: float
    execution_cost_bps: float
    loss_bps: float
    provenance_hash: str


@dataclass(frozen=True)
class CausalAttributionResult:
    state: CausalAttributionState
    pre_gap_bps: float
    post_gap_bps: float
    did_edge_bps: float
    did_cost_bps: float
    did_loss_bps: float
    paired_pre_windows: int
    paired_post_windows: int
    reason: str


def _pair(observations: Iterable[CohortPeriodObservation], period: str):
    buckets: dict[tuple[str, str, str], dict[str, CohortPeriodObservation]] = {}
    seen: set[tuple[str, str, str, str, str]] = set()
    for obs in observations:
        if obs.period != period:
            continue
        key5 = (obs.window_id, obs.regime, obs.context_key, obs.cohort, obs.period)
        if key5 in seen:
            return None, "duplicate cohort-period observation"
        seen.add(key5)
        if obs.cohort not in {"CONTROL", "CANARY"} or not obs.provenance_hash:
            return None, "invalid cohort/provenance"
        key = (obs.window_id, obs.regime, obs.context_key)
        buckets.setdefault(key, {})[obs.cohort] = obs
    pairs = []
    for key, cohorts in buckets.items():
        if set(cohorts) == {"CONTROL", "CANARY"}:
            pairs.append((cohorts["CONTROL"], cohorts["CANARY"]))
    return pairs, ""


def assess_canary_causal_attribution(
    observations: Iterable[CohortPeriodObservation],
    *,
    min_pre_windows: int = 4,
    min_post_windows: int = 4,
    material_edge_bps: float = 0.75,
    max_incremental_cost_bps: float = 1.0,
    max_incremental_loss_bps: float = 1.5,
) -> CausalAttributionResult:
    obs = list(observations)
    pre_pairs, pre_err = _pair(obs, "PRE")
    post_pairs, post_err = _pair(obs, "POST")
    if pre_pairs is None or post_pairs is None:
        return CausalAttributionResult(CausalAttributionState.CONTAMINATED, 0, 0, 0, 0, 0, 0, 0, pre_err or post_err)
    if len(pre_pairs) < min_pre_windows or len(post_pairs) < min_post_windows:
        return CausalAttributionResult(CausalAttributionState.INSUFFICIENT, 0, 0, 0, 0, 0, len(pre_pairs), len(post_pairs), "insufficient paired pre/post windows")

    def gaps(pairs):
        edge = [canary.edge_bps - control.edge_bps for control, canary in pairs]
        cost = [canary.execution_cost_bps - control.execution_cost_bps for control, canary in pairs]
        loss = [canary.loss_bps - control.loss_bps for control, canary in pairs]
        return mean(edge), mean(cost), mean(loss)

    pre_edge, pre_cost, pre_loss = gaps(pre_pairs)
    post_edge, post_cost, post_loss = gaps(post_pairs)
    did_edge = post_edge - pre_edge
    did_cost = post_cost - pre_cost
    did_loss = post_loss - pre_loss

    if did_cost > max_incremental_cost_bps or did_loss > max_incremental_loss_bps:
        state = CausalAttributionState.DEGRADED
        reason = "post-change relative cost/loss deterioration exceeds causal guard"
    elif did_edge >= material_edge_bps and did_cost <= 0.5 and did_loss <= 0.5:
        state = CausalAttributionState.IMPROVED
        reason = "material difference-in-differences improvement"
    elif did_edge <= -material_edge_bps:
        state = CausalAttributionState.DEGRADED
        reason = "material negative difference-in-differences effect"
    else:
        state = CausalAttributionState.NEUTRAL
        reason = "causal effect not materially different from baseline cohort gap"

    return CausalAttributionResult(state, pre_edge, post_edge, did_edge, did_cost, did_loss, len(pre_pairs), len(post_pairs), reason)
