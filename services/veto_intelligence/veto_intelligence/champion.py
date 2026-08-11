from __future__ import annotations

from dataclasses import dataclass


@dataclass(slots=True)
class ModelEvidence:
    version: str
    n: int
    mean_oos_edge_bps: float | None
    hit_rate: float | None
    decay_ratio: float | None
    stable_regimes: int


@dataclass(slots=True)
class ChallengerDecision:
    status: str
    review_required: bool
    reasons: list[str]
    edge_delta_bps: float | None = None


def compare_models(champion: ModelEvidence, challenger: ModelEvidence) -> ChallengerDecision:
    reasons: list[str] = []
    if challenger.n < 300:
        reasons.append("Challenger sample below 300 matched out-of-sample observations.")
    if challenger.stable_regimes < 2:
        reasons.append("Challenger is not stable across at least two market regimes.")
    if challenger.mean_oos_edge_bps is None or challenger.mean_oos_edge_bps <= 0:
        reasons.append("Challenger out-of-sample edge is not positive.")
    if challenger.hit_rate is None or challenger.hit_rate < .55:
        reasons.append("Challenger out-of-sample hit rate is below 55%.")
    if challenger.decay_ratio is not None and challenger.decay_ratio < .5:
        reasons.append("Challenger shows material recent edge decay.")

    edge_delta = None
    if challenger.mean_oos_edge_bps is not None and champion.mean_oos_edge_bps is not None:
        edge_delta = challenger.mean_oos_edge_bps - champion.mean_oos_edge_bps
        if edge_delta < 1.5:
            reasons.append("Challenger advantage versus champion is below 1.5 bps.")

    if reasons:
        return ChallengerDecision("HOLD_CHALLENGER", False, reasons, edge_delta)
    return ChallengerDecision(
        "REVIEW_REQUIRED",
        True,
        ["Challenger passed matched out-of-sample comparison. Manual champion review is required; no automatic switch is permitted."],
        edge_delta,
    )


def rollback_guard(champion: ModelEvidence) -> ChallengerDecision:
    reasons: list[str] = []
    if champion.mean_oos_edge_bps is not None and champion.mean_oos_edge_bps <= 0:
        reasons.append("Champion out-of-sample edge is non-positive.")
    if champion.hit_rate is not None and champion.hit_rate < .50:
        reasons.append("Champion out-of-sample hit rate fell below 50%.")
    if champion.decay_ratio is not None and champion.decay_ratio < .35:
        reasons.append("Champion recent edge decayed below 35% of prior edge.")
    return ChallengerDecision("ROLLBACK_REVIEW" if reasons else "CHAMPION_HEALTHY", bool(reasons), reasons)
