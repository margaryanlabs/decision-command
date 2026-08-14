from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

PortfolioCircuitAction = Literal["ALLOW", "HALT_NEW_RISK", "FLATTEN"]


@dataclass(frozen=True)
class PortfolioCircuitState:
    action: PortfolioCircuitAction
    reason: str
    drawdown_fraction: Decimal
    expected_shortfall_fraction: Decimal
    daily_loss_fraction: Decimal


def evaluate_portfolio_circuit(
    *,
    equity_usd: Decimal,
    high_watermark_equity_usd: Decimal,
    daily_start_equity_usd: Decimal,
    expected_shortfall_fraction: Decimal,
    max_drawdown_fraction: Decimal = Decimal("0.08"),
    max_daily_loss_fraction: Decimal = Decimal("0.025"),
    max_expected_shortfall_fraction: Decimal = Decimal("0.04"),
    emergency_drawdown_fraction: Decimal = Decimal("0.12"),
) -> PortfolioCircuitState:
    if equity_usd <= 0 or high_watermark_equity_usd <= 0 or daily_start_equity_usd <= 0:
        return PortfolioCircuitState("FLATTEN", "invalid or non-positive equity state", Decimal("1"), expected_shortfall_fraction, Decimal("1"))
    drawdown = max(Decimal("0"), (high_watermark_equity_usd - equity_usd) / high_watermark_equity_usd)
    daily_loss = max(Decimal("0"), (daily_start_equity_usd - equity_usd) / daily_start_equity_usd)
    if drawdown >= emergency_drawdown_fraction:
        return PortfolioCircuitState("FLATTEN", "emergency portfolio drawdown breached", drawdown, expected_shortfall_fraction, daily_loss)
    reasons=[]
    if drawdown >= max_drawdown_fraction:
        reasons.append("portfolio drawdown breached")
    if daily_loss >= max_daily_loss_fraction:
        reasons.append("portfolio daily loss breached")
    if expected_shortfall_fraction >= max_expected_shortfall_fraction:
        reasons.append("portfolio expected shortfall breached")
    if reasons:
        return PortfolioCircuitState("HALT_NEW_RISK", "; ".join(reasons), drawdown, expected_shortfall_fraction, daily_loss)
    return PortfolioCircuitState("ALLOW", "portfolio risk inside circuit limits", drawdown, expected_shortfall_fraction, daily_loss)
