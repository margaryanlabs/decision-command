from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


PORTFOLIO_RISK_VERSION = "portfolio-incremental-risk-v1"


@dataclass(slots=True, frozen=True)
class PortfolioPosition:
    instrument_id: str
    asset: str
    signed_notional_usd: float
    factor_exposures: Mapping[str, float]


@dataclass(slots=True, frozen=True)
class PortfolioState:
    account_equity_usd: float
    positions: tuple[PortfolioPosition, ...]
    maximum_gross_leverage: float
    maximum_asset_concentration: float
    drawdown_budget_usd: float | None = None


@dataclass(slots=True, frozen=True)
class PortfolioImpact:
    gross_leverage_before: float
    gross_leverage_after: float
    asset_concentration_after: float
    incremental_factor_exposure: dict[str, float]
    limit_breached: bool
    warnings: tuple[str, ...]
    calculation_version: str = PORTFOLIO_RISK_VERSION


def assess_portfolio_impact(
    portfolio: PortfolioState,
    *,
    asset: str,
    signed_notional_usd: float,
    factor_exposures: Mapping[str, float],
) -> PortfolioImpact:
    if portfolio.account_equity_usd <= 0:
        raise ValueError("Portfolio equity must be positive")
    gross_before = sum(abs(row.signed_notional_usd) for row in portfolio.positions)
    gross_after = gross_before + abs(signed_notional_usd)
    same_asset = sum(
        row.signed_notional_usd for row in portfolio.positions if row.asset == asset
    ) + signed_notional_usd
    concentration = abs(same_asset) / portfolio.account_equity_usd
    incremental = {
        factor: signed_notional_usd * loading / portfolio.account_equity_usd
        for factor, loading in factor_exposures.items()
    }
    existing_factor: dict[str, float] = {}
    for row in portfolio.positions:
        for factor, loading in row.factor_exposures.items():
            existing_factor[factor] = existing_factor.get(factor, 0.0) + (
                row.signed_notional_usd * loading / portfolio.account_equity_usd
            )
    warnings: list[str] = []
    gross_leverage_after = gross_after / portfolio.account_equity_usd
    if gross_leverage_after > portfolio.maximum_gross_leverage:
        warnings.append("Proposed trade breaches the configured gross-leverage limit.")
    if concentration > portfolio.maximum_asset_concentration:
        warnings.append("Proposed trade breaches the configured single-asset concentration limit.")
    for factor, delta in incremental.items():
        before = existing_factor.get(factor, 0.0)
        if abs(before) >= 0.5 and before * delta > 0:
            warnings.append(
                f"Trade increases existing {factor} exposure from {before:.2f} by {delta:.2f}."
            )
    breached = any("breaches" in warning for warning in warnings)
    return PortfolioImpact(
        round(gross_before / portfolio.account_equity_usd, 4),
        round(gross_leverage_after, 4),
        round(concentration, 4),
        {key: round(value, 4) for key, value in incremental.items()},
        breached,
        tuple(warnings),
    )
