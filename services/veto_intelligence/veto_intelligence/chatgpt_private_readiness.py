from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from .chatgpt_private_identity import PrivateIdentityError, PrivatePrincipal
from .chatgpt_private_portfolio_repository import PRIVATE_PORTFOLIO_SCOPE, PrivatePortfolioRepository


PRIVATE_READINESS_VERSION = "private-portfolio-readiness-v1"


def _age_seconds(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return max(0.0, (datetime.now(timezone.utc) - value.astimezone(timezone.utc)).total_seconds())


async def get_private_portfolio_readiness(
    repository: PrivatePortfolioRepository,
    *,
    principal: PrivatePrincipal,
    portfolio_id: str,
    max_age_seconds: int = 120,
) -> dict[str, Any]:
    """Check authenticated private-portfolio connection without exposing holdings.

    The result intentionally contains no position rows, balances beyond a boolean
    availability signal, or owner identifiers. It is suitable for routing decisions
    inside the trusted MCP/auth boundary.
    """
    if max_age_seconds < 5 or max_age_seconds > 3600:
        raise ValueError("max_age_seconds must be between 5 and 3600")
    try:
        principal.require_scope(PRIVATE_PORTFOLIO_SCOPE)
    except PrivateIdentityError as exc:
        return {
            "status": "AUTHENTICATION_REQUIRED",
            "portfolio_connected": False,
            "private_pretrade_ready": False,
            "reason": str(exc),
            "version": PRIVATE_READINESS_VERSION,
        }

    try:
        snapshot = await repository.load_latest(principal, portfolio_id=portfolio_id)
    except ValueError as exc:
        return {
            "status": "PORTFOLIO_UNAVAILABLE",
            "portfolio_connected": False,
            "private_pretrade_ready": False,
            "reason": str(exc),
            "version": PRIVATE_READINESS_VERSION,
        }

    age = _age_seconds(snapshot.observed_at)
    fresh = age is not None and age <= max_age_seconds
    return {
        "status": "READY" if fresh else "PORTFOLIO_STALE",
        "portfolio_connected": True,
        "private_pretrade_ready": fresh,
        "portfolio_id": snapshot.portfolio_id,
        "source": snapshot.source,
        "observed_at": snapshot.observed_at,
        "age_seconds": None if age is None else round(age, 2),
        "freshness_limit_seconds": max_age_seconds,
        "available_scopes": sorted(principal.scopes),
        "version": PRIVATE_READINESS_VERSION,
        "boundary": "Connection/readiness metadata only; holdings and balances are not returned.",
    }
