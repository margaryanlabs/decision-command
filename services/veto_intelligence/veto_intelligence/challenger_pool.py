from __future__ import annotations

from dataclasses import dataclass

from .champion import ModelEvidence


@dataclass(slots=True)
class PoolCandidate:
    version: str
    evidence: ModelEvidence
    edge_delta_bps: float | None
    score: float
    status: str
    reasons: list[str]


def rank_challenger_pool(champion: ModelEvidence, challengers: list[ModelEvidence], market_drift_status: str = "STABLE") -> list[PoolCandidate]:
    ranked: list[PoolCandidate] = []
    for model in challengers:
        reasons: list[str] = []
        delta = None if model.mean_oos_edge_bps is None or champion.mean_oos_edge_bps is None else model.mean_oos_edge_bps - champion.mean_oos_edge_bps
        sample_component = min(model.n / 500.0, 1.0) * 20
        hit_component = max(0.0, ((model.hit_rate or 0.0) - .5) / .15) * 25
        edge_component = max(0.0, min((model.mean_oos_edge_bps or 0.0) / 8.0, 1.0)) * 30
        stability_component = min(model.stable_regimes / 4.0, 1.0) * 15
        decay_component = min(max(model.decay_ratio or 0.0, 0.0), 1.0) * 10
        score = min(100.0, sample_component + hit_component + edge_component + stability_component + decay_component)

        status = "RESEARCH"
        if model.n < 150:
            reasons.append("Sample below 150 observations.")
        elif model.mean_oos_edge_bps is None or model.mean_oos_edge_bps <= 0:
            status = "REJECT"
            reasons.append("Out-of-sample edge is non-positive.")
        elif model.hit_rate is None or model.hit_rate < .52:
            status = "HOLD"
            reasons.append("OOS hit rate below 52%.")
        elif model.decay_ratio is not None and model.decay_ratio < .5:
            status = "HOLD"
            reasons.append("Recent edge decay is material.")
        elif model.n >= 300 and model.stable_regimes >= 2 and (model.hit_rate or 0) >= .55 and (delta is not None and delta >= 1.5):
            status = "CONTENDER"
            reasons.append("Candidate passed contender thresholds; manual comparison remains required.")
        else:
            status = "SHADOW"
            reasons.append("Evidence is positive but not mature enough for contender review.")

        if market_drift_status == "REGIME_DRIFT" and status == "CONTENDER":
            status = "HOLD"
            reasons.append("Market feature drift is active; contender promotion review is frozen until drift stabilizes.")
        ranked.append(PoolCandidate(model.version, model, delta, score, status, reasons))
    return sorted(ranked, key=lambda x: (x.status == "CONTENDER", x.score), reverse=True)
