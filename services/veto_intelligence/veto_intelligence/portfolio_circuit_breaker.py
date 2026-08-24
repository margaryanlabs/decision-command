from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal


PORTFOLIO_CIRCUIT_VERSION = "portfolio-circuit-v1"
PortfolioCircuitAction = Literal["ALLOW", "HALT_NEW_RISK", "FLATTEN"]


@dataclass(frozen=True)
class PortfolioCircuitState:
    action: PortfolioCircuitAction
    reason: str
    drawdown_fraction: Decimal
    expected_shortfall_fraction: Decimal
    daily_loss_fraction: Decimal
    version: str = PORTFOLIO_CIRCUIT_VERSION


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
    thresholds = (
        max_drawdown_fraction,
        max_daily_loss_fraction,
        max_expected_shortfall_fraction,
        emergency_drawdown_fraction,
    )
    if any(value < 0 for value in thresholds):
        raise ValueError("portfolio circuit thresholds cannot be negative")
    if emergency_drawdown_fraction < max_drawdown_fraction:
        raise ValueError("emergency drawdown threshold must be >= normal drawdown threshold")
    if expected_shortfall_fraction < 0:
        raise ValueError("expected_shortfall_fraction cannot be negative")

    if equity_usd <= 0 or high_watermark_equity_usd <= 0 or daily_start_equity_usd <= 0:
        return PortfolioCircuitState(
            "FLATTEN",
            "INVALID_EQUITY_STATE",
            Decimal("1"),
            expected_shortfall_fraction,
            Decimal("1"),
        )

    drawdown = max(
        Decimal("0"),
        (high_watermark_equity_usd - equity_usd) / high_watermark_equity_usd,
    )
    daily_loss = max(
        Decimal("0"),
        (daily_start_equity_usd - equity_usd) / daily_start_equity_usd,
    )

    if drawdown >= emergency_drawdown_fraction:
        return PortfolioCircuitState(
            "FLATTEN",
            "EMERGENCY_DRAWDOWN_BREACH",
            drawdown,
            expected_shortfall_fraction,
            daily_loss,
        )

    reasons: list[str] = []
    if drawdown >= max_drawdown_fraction:
        reasons.append("PORTFOLIO_DRAWDOWN_BREACH")
    if daily_loss >= max_daily_loss_fraction:
        reasons.append("PORTFOLIO_DAILY_LOSS_BREACH")
    if expected_shortfall_fraction >= max_expected_shortfall_fraction:
        reasons.append("EXPECTED_SHORTFALL_BREACH")

    if reasons:
        return PortfolioCircuitState(
            "HALT_NEW_RISK",
            ";".join(reasons),
            drawdown,
            expected_shortfall_fraction,
            daily_loss,
        )

    return PortfolioCircuitState(
        "ALLOW",
        "PORTFOLIO_INSIDE_LIMITS",
        drawdown,
        expected_shortfall_fraction,
        daily_loss,
    )
