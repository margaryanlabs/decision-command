from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


PORTFOLIO_CIRCUIT_VERSION = "portfolio-circuit-v2-observed-stress"


class PortfolioCircuitAction(StrEnum):
    ALLOW = "ALLOW"
    HALT_NEW_RISK = "HALT_NEW_RISK"
    EMERGENCY_EXIT_REQUIRED = "EMERGENCY_EXIT_REQUIRED"


@dataclass(slots=True, frozen=True)
class PortfolioCircuitPolicy:
    max_drawdown_fraction: float = 0.08
    emergency_drawdown_fraction: float = 0.12
    max_daily_loss_fraction: float = 0.025
    max_stress_loss_fraction: float = 0.05
    emergency_stress_loss_fraction: float = 0.10


@dataclass(slots=True, frozen=True)
class PortfolioCircuitState:
    action: PortfolioCircuitAction
    reason_codes: tuple[str, ...]
    drawdown_fraction: float
    daily_loss_fraction: float
    stress_loss_fraction: float
    version: str = PORTFOLIO_CIRCUIT_VERSION


def evaluate_portfolio_circuit(
    *,
    equity_usd: float,
    high_watermark_equity_usd: float,
    daily_start_equity_usd: float,
    stress_loss_fraction: float,
    policy: PortfolioCircuitPolicy | None = None,
) -> PortfolioCircuitState:
    """Evaluate portfolio-wide hard-stop conditions from observed evidence.

    This component never submits orders. EMERGENCY_EXIT_REQUIRED is an audited
    safety signal for the lifecycle/execution layer, not automatic flatten authority.
    """
    policy = policy or PortfolioCircuitPolicy()
    thresholds = (
        policy.max_drawdown_fraction,
        policy.emergency_drawdown_fraction,
        policy.max_daily_loss_fraction,
        policy.max_stress_loss_fraction,
        policy.emergency_stress_loss_fraction,
    )
    if any(value < 0 for value in thresholds):
        raise ValueError("Portfolio circuit thresholds cannot be negative")
    if policy.emergency_drawdown_fraction < policy.max_drawdown_fraction:
        raise ValueError("Emergency drawdown threshold must be >= drawdown threshold")
    if policy.emergency_stress_loss_fraction < policy.max_stress_loss_fraction:
        raise ValueError("Emergency stress threshold must be >= stress threshold")
    if stress_loss_fraction < 0:
        raise ValueError("Stress loss fraction cannot be negative")

    if equity_usd <= 0 or high_watermark_equity_usd <= 0 or daily_start_equity_usd <= 0:
        return PortfolioCircuitState(
            action=PortfolioCircuitAction.EMERGENCY_EXIT_REQUIRED,
            reason_codes=("INVALID_EQUITY_STATE",),
            drawdown_fraction=1.0,
            daily_loss_fraction=1.0,
            stress_loss_fraction=stress_loss_fraction,
        )

    drawdown = max(
        0.0,
        (high_watermark_equity_usd - equity_usd) / high_watermark_equity_usd,
    )
    daily_loss = max(
        0.0,
        (daily_start_equity_usd - equity_usd) / daily_start_equity_usd,
    )

    emergency_reasons: list[str] = []
    if drawdown >= policy.emergency_drawdown_fraction:
        emergency_reasons.append("EMERGENCY_DRAWDOWN_BREACH")
    if stress_loss_fraction >= policy.emergency_stress_loss_fraction:
        emergency_reasons.append("EMERGENCY_STRESS_BREACH")
    if emergency_reasons:
        return PortfolioCircuitState(
            action=PortfolioCircuitAction.EMERGENCY_EXIT_REQUIRED,
            reason_codes=tuple(emergency_reasons),
            drawdown_fraction=drawdown,
            daily_loss_fraction=daily_loss,
            stress_loss_fraction=stress_loss_fraction,
        )

    halt_reasons: list[str] = []
    if drawdown >= policy.max_drawdown_fraction:
        halt_reasons.append("PORTFOLIO_DRAWDOWN_BREACH")
    if daily_loss >= policy.max_daily_loss_fraction:
        halt_reasons.append("PORTFOLIO_DAILY_LOSS_BREACH")
    if stress_loss_fraction >= policy.max_stress_loss_fraction:
        halt_reasons.append("PORTFOLIO_STRESS_BREACH")
    if halt_reasons:
        return PortfolioCircuitState(
            action=PortfolioCircuitAction.HALT_NEW_RISK,
            reason_codes=tuple(halt_reasons),
            drawdown_fraction=drawdown,
            daily_loss_fraction=daily_loss,
            stress_loss_fraction=stress_loss_fraction,
        )

    return PortfolioCircuitState(
        action=PortfolioCircuitAction.ALLOW,
        reason_codes=("PORTFOLIO_INSIDE_LIMITS",),
        drawdown_fraction=drawdown,
        daily_loss_fraction=daily_loss,
        stress_loss_fraction=stress_loss_fraction,
    )
