from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import sqrt
from typing import Literal, Mapping, Sequence

LeadLagState = Literal["LEADER", "ALIGNED", "LAGGER", "STALE", "INSUFFICIENT"]


@dataclass(frozen=True)
class VenueReturnSeries:
    exchange: str
    returns_bps: tuple[Decimal, ...]
    book_age_ms: int


@dataclass(frozen=True)
class VenueLeadLagAssessment:
    exchange: str
    state: LeadLagState
    lead_score: Decimal
    lag_score: Decimal
    best_lead_lag_steps: int
    confidence: Decimal
    reason: str


def _corr(a: Sequence[Decimal], b: Sequence[Decimal]) -> Decimal:
    n = min(len(a), len(b))
    if n < 6:
        return Decimal("0")
    aa = [float(x) for x in a[-n:]]
    bb = [float(x) for x in b[-n:]]
    ma = sum(aa) / n
    mb = sum(bb) / n
    va = sum((x - ma) ** 2 for x in aa)
    vb = sum((x - mb) ** 2 for x in bb)
    if va <= 0 or vb <= 0:
        return Decimal("0")
    cov = sum((x - ma) * (y - mb) for x, y in zip(aa, bb))
    return Decimal(str(cov / sqrt(va * vb)))


def assess_cross_venue_lead_lag(
    series: Sequence[VenueReturnSeries],
    *,
    max_lag_steps: int = 3,
    stale_book_age_ms: int = 3500,
    min_points: int = 24,
    min_lead_score: Decimal = Decimal("0.35"),
    min_confidence: Decimal = Decimal("0.55"),
) -> tuple[VenueLeadLagAssessment, ...]:
    """Estimate which venue leads common price discovery versus merely lagging/stale.

    For each venue we compare its current returns with the future returns of the other
    venues over small positive lags. A real leader should explain subsequent peer moves;
    a lagger is better explained by past peer moves. This is SHADOW/PAPER evidence only.
    """
    valid = [s for s in series if len(s.returns_bps) >= min_points]
    out: list[VenueLeadLagAssessment] = []
    if len(valid) < 2:
        return tuple(
            VenueLeadLagAssessment(s.exchange, "INSUFFICIENT", Decimal("0"), Decimal("0"), 0, Decimal("0"), "not enough cross-venue return history")
            for s in series
        )

    by_exchange: Mapping[str, VenueReturnSeries] = {s.exchange: s for s in valid}
    for s in series:
        if s.exchange not in by_exchange:
            out.append(VenueLeadLagAssessment(s.exchange, "INSUFFICIENT", Decimal("0"), Decimal("0"), 0, Decimal("0"), "venue history is too short"))
            continue
        if s.book_age_ms >= stale_book_age_ms:
            out.append(VenueLeadLagAssessment(s.exchange, "STALE", Decimal("0"), Decimal("0"), 0, Decimal("1"), "book is stale; lead/lag evidence cannot rescue venue"))
            continue

        lead_scores: list[tuple[Decimal, int]] = []
        lag_scores: list[tuple[Decimal, int]] = []
        for lag in range(1, max_lag_steps + 1):
            peer_leads: list[Decimal] = []
            peer_lags: list[Decimal] = []
            for peer in valid:
                if peer.exchange == s.exchange:
                    continue
                n = min(len(s.returns_bps), len(peer.returns_bps))
                if n <= lag + 6:
                    continue
                # s(t) vs peer(t+lag): s leading peer.
                peer_leads.append(_corr(s.returns_bps[-n:-lag], peer.returns_bps[-n + lag :]))
                # peer(t) vs s(t+lag): s lagging peer.
                peer_lags.append(_corr(peer.returns_bps[-n:-lag], s.returns_bps[-n + lag :]))
            if peer_leads:
                lead_scores.append((sum(peer_leads, Decimal("0")) / Decimal(len(peer_leads)), lag))
            if peer_lags:
                lag_scores.append((sum(peer_lags, Decimal("0")) / Decimal(len(peer_lags)), lag))

        best_lead, lead_lag = max(lead_scores, default=(Decimal("0"), 0), key=lambda x: x[0])
        best_lag, _ = max(lag_scores, default=(Decimal("0"), 0), key=lambda x: x[0])
        separation = best_lead - best_lag
        confidence = min(Decimal("1"), max(Decimal("0"), abs(separation) + max(best_lead, best_lag) * Decimal("0.5")))

        if best_lead >= min_lead_score and separation >= Decimal("0.10") and confidence >= min_confidence:
            state: LeadLagState = "LEADER"
            reason = "venue moves tend to precede aligned moves on peer venues"
        elif best_lag >= min_lead_score and separation <= Decimal("-0.10") and confidence >= min_confidence:
            state = "LAGGER"
            reason = "venue is better explained by earlier peer moves"
        else:
            state = "ALIGNED"
            reason = "no statistically material directional lead/lag separation"
        out.append(VenueLeadLagAssessment(s.exchange, state, best_lead, best_lag, lead_lag, confidence, reason))
    return tuple(out)
