from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


CANARY_ROLLBACK_VERSION = "canary-rollback-v1"


class CanaryDirective(StrEnum):
    CONTINUE = "CONTINUE"
    REDUCE = "REDUCE"
    HALT = "HALT"
    ROLLBACK_TO_PAPER = "ROLLBACK_TO_PAPER"


@dataclass(slots=True, frozen=True)
class CanaryRuntimeState:
    starting_equity_usd: float
    current_equity_usd: float
    daily_pnl_usd: float
    realized_trades: int
    consecutive_losses: int
    unresolved_execution_incidents: int
    reconciliation_ok: bool
    protective_orders_ok: bool
    data_quality_score: float
    venue_health_score: float


@dataclass(slots=True, frozen=True)
class CanaryRollbackPolicy:
    maximum_canary_drawdown_pct: float = 0.02
    maximum_daily_loss_pct: float = 0.01
    reduce_after_losses: int = 2
    halt_after_losses: int = 3
    minimum_data_quality: float = 80.0
    minimum_venue_health: float = 80.0


@dataclass(slots=True, frozen=True)
class CanaryRuntimeDirective:
    directive: CanaryDirective
    risk_multiplier: float
    reasons: tuple[str, ...]
    version: str = CANARY_ROLLBACK_VERSION


def evaluate_canary_runtime(
    state: CanaryRuntimeState,
    *,
    policy: CanaryRollbackPolicy | None = None,
) -> CanaryRuntimeDirective:
    policy = policy or CanaryRollbackPolicy()
    if state.starting_equity_usd <= 0 or state.current_equity_usd <= 0:
        raise ValueError("canary equity must be positive")

    reasons: list[str] = []
    drawdown = max(0.0, (state.starting_equity_usd - state.current_equity_usd) / state.starting_equity_usd)
    daily_loss = max(0.0, -state.daily_pnl_usd / state.starting_equity_usd)

    if state.unresolved_execution_incidents > 0:
        reasons.append("EXECUTION_INCIDENT")
    if not state.reconciliation_ok:
        reasons.append("RECONCILIATION_FAILED")
    if not state.protective_orders_ok:
        reasons.append("PROTECTION_FAILED")
    if state.data_quality_score < policy.minimum_data_quality:
        reasons.append("DATA_QUALITY_DEGRADED")
    if state.venue_health_score < policy.minimum_venue_health:
        reasons.append("VENUE_HEALTH_DEGRADED")

    if reasons:
        return CanaryRuntimeDirective(CanaryDirective.ROLLBACK_TO_PAPER, 0.0, tuple(reasons))
    if drawdown >= policy.maximum_canary_drawdown_pct:
        return CanaryRuntimeDirective(CanaryDirective.ROLLBACK_TO_PAPER, 0.0, ("CANARY_DRAWDOWN_LIMIT",))
    if daily_loss >= policy.maximum_daily_loss_pct:
        return CanaryRuntimeDirective(CanaryDirective.HALT, 0.0, ("CANARY_DAILY_LOSS_LIMIT",))
    if state.consecutive_losses >= policy.halt_after_losses:
        return CanaryRuntimeDirective(CanaryDirective.HALT, 0.0, ("CANARY_LOSS_STREAK_HALT",))
    if state.consecutive_losses >= policy.reduce_after_losses:
        return CanaryRuntimeDirective(CanaryDirective.REDUCE, 0.5, ("CANARY_LOSS_STREAK_REDUCE",))
    return CanaryRuntimeDirective(CanaryDirective.CONTINUE, 1.0, ())
