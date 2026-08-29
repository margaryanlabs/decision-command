from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


CAPITAL_GOVERNOR_VERSION = "capital-governor-v2-observed"


class CapitalMode(StrEnum):
    NORMAL = "NORMAL"
    THROTTLED = "THROTTLED"
    HALTED = "HALTED"


@dataclass(slots=True, frozen=True)
class CapitalGovernorPolicy:
    daily_loss_throttle_pct: float = 0.015
    daily_loss_halt_pct: float = 0.025
    drawdown_throttle_pct: float = 0.05
    drawdown_halt_pct: float = 0.08
    max_consecutive_losses_before_throttle: int = 3
    max_consecutive_losses_before_halt: int = 5
    maximum_open_risk_pct: float = 0.02
    minimum_system_quality: float = 70.0


@dataclass(slots=True, frozen=True)
class CapitalGovernorState:
    equity_usd: float
    peak_equity_usd: float
    session_start_equity_usd: float
    daily_pnl_usd: float
    open_risk_usd: float
    consecutive_losses: int
    system_quality_score: float


@dataclass(slots=True, frozen=True)
class CapitalDirective:
    mode: CapitalMode
    risk_multiplier: float
    allow_new_entries: bool
    reason_codes: tuple[str, ...]
    version: str = CAPITAL_GOVERNOR_VERSION


def _validate_state(state: CapitalGovernorState) -> None:
    if state.equity_usd <= 0:
        raise ValueError("Equity must be positive")
    if state.peak_equity_usd <= 0:
        raise ValueError("Peak equity must be positive")
    if state.session_start_equity_usd <= 0:
        raise ValueError("Session-start equity must be positive")
    if state.open_risk_usd < 0:
        raise ValueError("Open risk cannot be negative")
    if state.consecutive_losses < 0:
        raise ValueError("Consecutive losses cannot be negative")
    if not 0.0 <= state.system_quality_score <= 100.0:
        raise ValueError("System quality score must be between 0 and 100")


def evaluate_capital_governor(
    state: CapitalGovernorState,
    *,
    policy: CapitalGovernorPolicy | None = None,
) -> CapitalDirective:
    """Return a monotonic risk directive from observed capital telemetry.

    Capital Governor has no authority to increase upstream allocation. NORMAL is
    a 1.0 ceiling, THROTTLED is below 1.0, and HALTED is exactly zero.
    """
    _validate_state(state)
    policy = policy or CapitalGovernorPolicy()

    daily_loss_pct = max(0.0, -state.daily_pnl_usd / state.session_start_equity_usd)
    drawdown_pct = max(
        0.0,
        (state.peak_equity_usd - state.equity_usd) / state.peak_equity_usd,
    )
    open_risk_pct = max(0.0, state.open_risk_usd / state.equity_usd)
    reasons: list[str] = []

    if daily_loss_pct >= policy.daily_loss_halt_pct:
        reasons.append("DAILY_LOSS_HALT")
    if drawdown_pct >= policy.drawdown_halt_pct:
        reasons.append("DRAWDOWN_HALT")
    if state.consecutive_losses >= policy.max_consecutive_losses_before_halt:
        reasons.append("LOSS_STREAK_HALT")
    if state.system_quality_score < policy.minimum_system_quality:
        reasons.append("SYSTEM_QUALITY_HALT")
    if open_risk_pct >= policy.maximum_open_risk_pct:
        reasons.append("OPEN_RISK_BUDGET_EXHAUSTED")

    if reasons:
        return CapitalDirective(
            mode=CapitalMode.HALTED,
            risk_multiplier=0.0,
            allow_new_entries=False,
            reason_codes=tuple(reasons),
        )

    multiplier = 1.0
    if daily_loss_pct >= policy.daily_loss_throttle_pct:
        multiplier *= 0.5
        reasons.append("DAILY_LOSS_THROTTLE")
    if drawdown_pct >= policy.drawdown_throttle_pct:
        multiplier *= 0.5
        reasons.append("DRAWDOWN_THROTTLE")
    if state.consecutive_losses >= policy.max_consecutive_losses_before_throttle:
        multiplier *= 0.5
        reasons.append("LOSS_STREAK_THROTTLE")
    if open_risk_pct >= policy.maximum_open_risk_pct * 0.75:
        multiplier *= 0.5
        reasons.append("OPEN_RISK_NEAR_LIMIT")

    if reasons:
        return CapitalDirective(
            mode=CapitalMode.THROTTLED,
            risk_multiplier=max(0.1, min(1.0, round(multiplier, 4))),
            allow_new_entries=True,
            reason_codes=tuple(reasons),
        )

    return CapitalDirective(
        mode=CapitalMode.NORMAL,
        risk_multiplier=1.0,
        allow_new_entries=True,
        reason_codes=(),
    )


def bounded_notional(upstream_notional_usd: float, directive: CapitalDirective) -> float:
    """Apply Governor as a one-way ceiling; never increase upstream authority."""
    upstream = max(0.0, float(upstream_notional_usd))
    multiplier = max(0.0, min(1.0, float(directive.risk_multiplier)))
    if not directive.allow_new_entries or directive.mode is CapitalMode.HALTED:
        return 0.0
    return round(min(upstream, upstream * multiplier), 2)
