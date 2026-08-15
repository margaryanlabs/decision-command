from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import exp, log
from typing import Iterable, Literal

State = Literal["HEALTHY", "WATCH", "QUARANTINE"]


@dataclass(frozen=True)
class SequentialEdgeState:
    observations: int
    log_odds_alive: Decimal
    posterior_alive: Decimal
    state: State
    reason: str


def _clamp_probability(p: Decimal) -> Decimal:
    eps = Decimal("0.000001")
    return max(eps, min(Decimal("1") - eps, p))


def _to_log_odds(p: Decimal) -> Decimal:
    p = _clamp_probability(p)
    return Decimal(str(log(float(p / (Decimal("1") - p)))))


def _from_log_odds(x: Decimal) -> Decimal:
    return Decimal(str(1.0 / (1.0 + exp(-float(x)))))


def update_edge_posterior(
    prior_alive: Decimal,
    returns_bps: Iterable[Decimal],
    *,
    expected_edge_bps: Decimal = Decimal("2"),
    noise_scale_bps: Decimal = Decimal("12"),
    watch_threshold: Decimal = Decimal("0.45"),
    quarantine_threshold: Decimal = Decimal("0.15"),
) -> SequentialEdgeState:
    """Sequential evidence update for whether a SHADOW policy edge is still alive.

    This is intentionally conservative and only controls PAPER/SHADOW allocation. It
    compares each observed return under two simple hypotheses: alive edge centered on
    expected_edge_bps versus dead edge centered on zero, with a shared noise scale.
    The resulting log-likelihood ratio is accumulated online.
    """
    if noise_scale_bps <= 0:
        raise ValueError("noise_scale_bps must be positive")
    if not (Decimal("0") < quarantine_threshold < watch_threshold < Decimal("1")):
        raise ValueError("thresholds must satisfy 0 < quarantine < watch < 1")
    log_odds = _to_log_odds(prior_alive)
    n = 0
    sigma2 = noise_scale_bps * noise_scale_bps
    for r in returns_bps:
        n += 1
        llr = -((r - expected_edge_bps) ** 2) / (Decimal("2") * sigma2) + (r ** 2) / (Decimal("2") * sigma2)
        log_odds += llr
    posterior = _from_log_odds(log_odds)
    if posterior <= quarantine_threshold:
        return SequentialEdgeState(n, log_odds, posterior, "QUARANTINE", "posterior probability of surviving edge fell below quarantine threshold")
    if posterior <= watch_threshold:
        return SequentialEdgeState(n, log_odds, posterior, "WATCH", "posterior probability of surviving edge is weak")
    return SequentialEdgeState(n, log_odds, posterior, "HEALTHY", "sequential evidence still supports surviving edge")
