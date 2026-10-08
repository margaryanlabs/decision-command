"""Research-only horizon comparison and snapshot bridge for VETO belief states.

Jensen-Shannon divergence compares *relative, uncalibrated* regime model
weights. Different horizons can legitimately disagree: this is an observation
to investigate, not a buy/sell or liquidation-cascade prediction.
"""
from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from math import log
from typing import Sequence

from .market_belief import BeliefStatus, RegimeBelief
from .market_state_snapshot import HORIZONS, HorizonState

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


class CrossHorizonStatus(StrEnum):
    OBSERVED_DIVERGENCE_INDEX = "OBSERVED_DIVERGENCE_INDEX"
    UNAVAILABLE_EVIDENCE = "UNAVAILABLE_EVIDENCE"
    INCOMPATIBLE_REGIME_LABELS = "INCOMPATIBLE_REGIME_LABELS"


@dataclass(frozen=True)
class CrossHorizonFracture:
    status: CrossHorizonStatus
    horizons: tuple[str, ...]
    normalized_js_divergence_index: float | None
    largest_disagreement_pair: tuple[str, str] | None
    largest_pairwise_js_index: float | None
    reason: str
    research_status: str = RESEARCH_STATUS
    production_decision_authority: bool = False


def belief_to_horizon_state(belief: RegimeBelief) -> HorizonState:
    """Only actual fresh feature evidence can become a decision snapshot.

    No fallback to current regimes or arbitrary confidence percentages.
    Unavailable horizons must be missing in the snapshot rather than filled.
    """
    if belief.horizon not in HORIZONS:
        raise ValueError("unsupported horizon")
    if (
        belief.status is not BeliefStatus.MODEL_IMPLIED_SHADOW
        or belief.latest_observed_at is None
        or belief.latest_available_at is None
        or belief.leading_regime is None
        or belief.strength_index is None
        or belief.model_entropy_index is None
    ):
        raise ValueError("unavailable market belief cannot be promoted into a snapshot")
    if belief.production_decision_authority:
        raise ValueError("live decision authority is prohibited")
    entropy_label = (
        "UNVALIDATED_HIGH_ENTROPY"
        if belief.model_entropy_index >= 0.75
        else "UNVALIDATED_MODERATE_ENTROPY"
        if belief.model_entropy_index >= 0.4
        else "UNVALIDATED_LOW_ENTROPY"
    )
    return HorizonState(
        horizon=belief.horizon,
        regime_label=belief.leading_regime,
        state_strength_index=belief.strength_index,
        evidence_coverage_index=belief.evidence_coverage_index,
        uncertainty_label=entropy_label,
        observed_at=belief.latest_observed_at,
        available_at=belief.latest_available_at,
        feature_version=belief.model_version,
        missing_domains=belief.missing_domains,
    )


def compare_shadow_horizon_beliefs(
    beliefs: Sequence[RegimeBelief],
) -> CrossHorizonFracture:
    """Measure horizon disagreement only for aligned, comparable label spaces.

    Normalized multi-distribution JSD is in [0,1] for a common label simplex.
    Model weights are NOT calibrated probabilities. The returned value is an
    exploratory index, not probability of a regime transition.
    """
    if len(beliefs) < 2:
        raise ValueError("two or more horizon beliefs required")
    seen = set()
    for item in beliefs:
        if item.horizon not in HORIZONS or item.horizon in seen:
            raise ValueError("supported unique horizons required")
        seen.add(item.horizon)
        if item.production_decision_authority:
            raise ValueError("cannot compare beliefs with production decision authority")
    ordered = sorted(beliefs, key=lambda item: HORIZONS.index(item.horizon))
    names = tuple(item.horizon for item in ordered)
    timestamps = {item.as_of for item in ordered}
    if len(timestamps) != 1:
        raise ValueError("belief snapshots must have exactly aligned as_of timestamps")
    if any(item.status is not BeliefStatus.MODEL_IMPLIED_SHADOW for item in ordered):
        return CrossHorizonFracture(
            CrossHorizonStatus.UNAVAILABLE_EVIDENCE,
            names, None, None, None, "ONE_OR_MORE_HORIZONS_HAVE_NO_FRESH_EVIDENCE",
        )
    taxonomy = tuple(name for name, _ in ordered[0].regime_weights)
    if len(taxonomy) < 2 or any(
        set(dict(item.regime_weights)) != set(taxonomy) for item in ordered
    ):
        return CrossHorizonFracture(
            CrossHorizonStatus.INCOMPATIBLE_REGIME_LABELS,
            names, None, None, None, "HORIZON_LABEL_SETS_ARE_INCOMPARABLE",
        )
    rows = [[dict(item.regime_weights)[name] for name in taxonomy] for item in ordered]
    for row in rows:
        if any(not 0 <= weight <= 1 for weight in row) or abs(sum(row) - 1) > 1e-6:
            raise ValueError("invalid relative model weights")
    center = [sum(row[j] for row in rows) / len(rows) for j in range(len(taxonomy))]
    normalized = (_entropy(center) - sum(_entropy(row) for row in rows) / len(rows))
    normalized /= log(len(taxonomy))
    normalized = max(0.0, min(1.0, normalized))

    pair: tuple[str, str] | None = None
    max_score = -1.0
    for i in range(len(rows)):
        for j in range(i + 1, len(rows)):
            mid = [(a + b) / 2 for a, b in zip(rows[i], rows[j], strict=True)]
            score = (_entropy(mid) - (_entropy(rows[i]) + _entropy(rows[j])) / 2)
            score /= log(len(taxonomy))
            if score > max_score:
                max_score = score
                pair = (ordered[i].horizon, ordered[j].horizon)
    return CrossHorizonFracture(
        CrossHorizonStatus.OBSERVED_DIVERGENCE_INDEX, names,
        normalized, pair, min(1.0, max(0.0, max_score)),
        "UNVALIDATED_RELATIVE_WEIGHTS_NO_CAUSAL_INTERPRETATION",
    )


def _entropy(row: Sequence[float]) -> float:
    return -sum(value * log(value) for value in row if value > 0)
