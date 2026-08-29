from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


PORTFOLIO_BRAIN_VERSION = "portfolio-brain-v1"


@dataclass(frozen=True, slots=True)
class PortfolioExposure:
    asset: str
    signed_notional_usd: float


@dataclass(frozen=True, slots=True)
class ProposedExposure:
    asset: str
    signed_notional_usd: float


@dataclass(frozen=True, slots=True)
class PortfolioBrainDecision:
    state: str
    size_multiplier: float
    correlated_same_direction_usd: float
    correlation_coverage: float
    top_drivers: tuple[tuple[str, float], ...]
    reasons: tuple[str, ...]
    version: str = PORTFOLIO_BRAIN_VERSION


def evaluate_portfolio_brain(
    existing: tuple[PortfolioExposure, ...],
    proposed: ProposedExposure,
    *,
    equity_usd: float,
    correlations: Mapping[tuple[str, str], float],
    maximum_correlated_exposure_pct: float = 55.0,
    reduce_threshold_pct: float = 40.0,
    minimum_correlation_coverage: float = 0.70,
) -> PortfolioBrainDecision:
    if equity_usd <= 0:
        return PortfolioBrainDecision("VETO", 0.0, 0.0, 0.0, (), ("portfolio equity is not observed",))
    if proposed.signed_notional_usd == 0:
        return PortfolioBrainDecision("VETO", 0.0, 0.0, 1.0, (), ("proposed exposure is zero",))

    sign = 1.0 if proposed.signed_notional_usd > 0 else -1.0
    relevant = [row for row in existing if row.signed_notional_usd != 0]
    known = 0
    correlated = 0.0
    drivers: list[tuple[str, float]] = []
    for row in relevant:
        key = (proposed.asset, row.asset)
        reverse = (row.asset, proposed.asset)
        corr = correlations.get(key, correlations.get(reverse))
        if corr is None:
            continue
        known += 1
        same_direction_notional = max(0.0, sign * row.signed_notional_usd)
        contribution = same_direction_notional * max(0.0, min(1.0, float(corr)))
        correlated += contribution
        if contribution > 0:
            drivers.append((row.asset, contribution))

    coverage = 1.0 if not relevant else known / len(relevant)
    proposed_abs = abs(proposed.signed_notional_usd)
    total_correlated = correlated + proposed_abs
    pct = 100.0 * total_correlated / equity_usd
    reasons: list[str] = []

    if coverage < minimum_correlation_coverage:
        reasons.append("correlation coverage is insufficient for portfolio authority")
        state = "WAIT"
        multiplier = 0.0
    elif pct >= maximum_correlated_exposure_pct:
        reasons.append("correlated same-direction exposure exceeds portfolio limit")
        state = "VETO"
        multiplier = 0.0
    elif pct >= reduce_threshold_pct:
        # REDUCE must actually reduce the proposed exposure back to the reduction
        # threshold. Using the hard maximum here can yield multiplier=1.0 while
        # returning state=REDUCE, which lets hidden correlated concentration pass
        # through the autonomy pipeline unchanged.
        headroom = max(0.0, reduce_threshold_pct - 100.0 * correlated / equity_usd)
        multiplier = max(0.0, min(1.0, headroom / max(100.0 * proposed_abs / equity_usd, 1e-9)))
        if multiplier <= 0.0:
            reasons.append("existing correlated exposure leaves no headroom for new risk")
            state = "VETO"
        else:
            reasons.append("correlated exposure requires reduced position size")
            state = "REDUCE"
    else:
        state = "ALLOW"
        multiplier = 1.0

    top = tuple((asset, round(value, 2)) for asset, value in sorted(drivers, key=lambda item: -item[1])[:5])
    return PortfolioBrainDecision(
        state,
        round(multiplier, 4),
        round(total_correlated, 2),
        round(coverage, 4),
        top,
        tuple(reasons),
    )
