from __future__ import annotations

from dataclasses import asdict
from typing import Any, Mapping

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_portfolio_repository import PrivatePortfolioRepository
from .portfolio_risk import assess_portfolio_impact


PRIVATE_PORTFOLIO_DECISION_VERSION = "private-portfolio-decision-v1"


async def analyze_private_portfolio_trade(
    *,
    repository: PrivatePortfolioRepository,
    principal: PrivatePrincipal,
    portfolio_id: str,
    asset: str,
    signed_notional_usd: float,
    factor_exposures: Mapping[str, float] | None = None,
    market_decision: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Combine authenticated portfolio risk with an observed market decision.

    Authentication/ownership is enforced by the repository. Market evidence is supplied
    by the VETO runtime layer; absence never becomes an invented market recommendation.
    This function does not execute or route trades.
    """
    snapshot = await repository.load_latest(principal, portfolio_id=portfolio_id)
    clean_asset = str(asset or "").strip().upper()
    if not clean_asset:
        raise ValueError("asset is required")
    notional = float(signed_notional_usd)
    if notional == 0:
        raise ValueError("signed_notional_usd must be non-zero")

    impact = assess_portfolio_impact(
        snapshot.state,
        asset=clean_asset,
        signed_notional_usd=notional,
        factor_exposures=factor_exposures or {},
    )

    if impact.limit_breached:
        portfolio_verdict = "VETO"
    elif impact.warnings:
        portfolio_verdict = "CAUTION"
    else:
        portfolio_verdict = "WITHIN_LIMITS"

    market_status = str((market_decision or {}).get("status") or "DECISION_UNAVAILABLE")
    market_verdict = (market_decision or {}).get("verdict")
    combined = "DECISION_UNAVAILABLE"
    if market_status != "DECISION_UNAVAILABLE":
        combined = "VETO" if portfolio_verdict == "VETO" else str(market_verdict or "REVIEW")

    return {
        "status": "CALCULATED_FROM_AUTHENTICATED_PORTFOLIO",
        "combined_verdict": combined,
        "market": {
            "status": market_status,
            "verdict": market_verdict,
        },
        "portfolio": {
            "verdict": portfolio_verdict,
            "portfolio_id": snapshot.portfolio_id,
            "source": snapshot.source,
            "observed_at": snapshot.observed_at,
            "impact": asdict(impact),
        },
        "decision_version": PRIVATE_PORTFOLIO_DECISION_VERSION,
        "boundary": "Authenticated owner-scoped decision support only; no trade is placed, routed, modified, or executed.",
    }
