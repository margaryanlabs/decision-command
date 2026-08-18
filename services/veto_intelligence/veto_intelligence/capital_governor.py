from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


CAPITAL_GOVERNOR_VERSION = "capital-governor-v1"


class CapitalMode(StrEnum):
    NORMAL = "NORMAL"
    REDUCED = "REDUCED"
    HALTED = "HALTED"


@dataclass(slots=True, frozen=True)
class CapitalGovernorPolicy:
    daily_loss_reduce_pct: float = 0.015
    daily_loss_halt_pct: float = 0.025
    drawdown_reduce_pct: float = 0.05
    drawdown_halt_pct: float = 0.08
    max_consecutive_losses_before_reduce: int = 3
    max_consecutive_losses_before_halt: int = 5
    maximum_open_risk_pct: float = 0.02
    minimum_system_quality: float = 70.0


@dataclass(slots=True, frozen=True)
class CapitalGovernorState:
    equity_usd: float
    peak_equity_usd: float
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


def evaluate_capital_governor(
    state: CapitalGovernorState,
    *,
    policy: CapitalGovernorPolicy | None = None,
) -> CapitalDirective:
    policy = policy or CapitalGovernorPolicy()
    if state.equity_usd <= 0:
        raise ValueError("Equity must be positive")

    daily_loss_pct = max(0.0, -state.daily_pnl_usd / state.equity_usd)
    drawdown_pct = (
        0.0
        if state.peak_equity_usd <= 0
        else max(0.0, (state.peak_equity_usd - state.equity_usd) / state.peak_equity_usd)
    )
    open_risk_pct = max(0.0, state.open_risk_usd / state.equity_usd)
    reasons: list[str] = []

    halt = False
    if daily_loss_pct >= policy.daily_loss_halt_pct:
        halt = True
        reasons.append("DAILY_LOSS_HALT")
    if drawdown_pct >= policy.drawdown_halt_pct:
        halt = True
        reasons.append("DRAWDOWN_HALT")
    if state.consecutive_losses >= policy.max_consecutive_losses_before_halt:
        halt = True
        reasons.append("LOSS_STREAK_HALT")
    if state.system_quality_score < policy.minimum_system_quality:
        halt = True
        reasons.append("SYSTEM_QUALITY_HALT")
    if open_risk_pct >= policy.maximum_open_risk_pct:
        halt = True
        reasons.append("OPEN_RISK_BUDGET_EXHAUSTED")

    if halt:
        return CapitalDirective(CapitalMode.HALTED, 0.0, False, tuple(reasons))

    multiplier = 1.0
    reduced = False
    if daily_loss_pct >= policy.daily_loss_reduce_pct:
        multiplier *= 0.5
        reduced = True
        reasons.append("DAILY_LOSS_REDUCE")
    if drawdown_pct >= policy.drawdown_reduce_pct:
        multiplier *= 0.5
        reduced = True
        reasons.append("DRAWDOWN_REDUCE")
    if state.consecutive_losses >= policy.max_consecutive_losses_before_reduce:
        multiplier *= 0.5
        reduced = True
        reasons.append("LOSS_STREAK_REDUCE")
    if open_risk_pct >= policy.maximum_open_risk_pct * 0.75:
        multiplier *= 0.5
        reduced = True
        reasons.append("OPEN_RISK_NEAR_LIMIT")

    return CapitalDirective(
        CapitalMode.REDUCED if reduced else CapitalMode.NORMAL,
        max(0.1, round(multiplier, 4)),
        True,
        tuple(reasons),
    )
