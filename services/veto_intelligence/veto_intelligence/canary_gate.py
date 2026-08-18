from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .paper_performance import PerformanceSummary


CANARY_GATE_VERSION = "live-canary-gate-v1"


class CanaryState(StrEnum):
    BLOCKED = "BLOCKED"
    ELIGIBLE = "ELIGIBLE"


@dataclass(slots=True, frozen=True)
class CanaryPolicy:
    """Conservative engineering admission gates, not a profitability guarantee."""

    minimum_trades: int = 200
    minimum_win_rate: float = 0.42
    minimum_expectancy_r: float = 0.08
    minimum_profit_factor: float = 1.15
    maximum_drawdown_pct: float = 0.08
    maximum_cost_share_of_gross_profit: float = 0.35
    minimum_recovery_drills: int = 3
    maximum_unresolved_incidents: int = 0


@dataclass(slots=True, frozen=True)
class CanaryEvidence:
    performance: PerformanceSummary
    gross_profit_usd: float
    recovery_drills_passed: int
    unresolved_execution_incidents: int
    private_adapter_verified: bool
    secret_vault_verified: bool
    protective_order_verified: bool
    reconciliation_verified: bool


@dataclass(slots=True, frozen=True)
class CanaryDirective:
    state: CanaryState
    maximum_equity_fraction: float
    reasons: tuple[str, ...]
    version: str = CANARY_GATE_VERSION


def evaluate_canary_eligibility(
    evidence: CanaryEvidence,
    *,
    policy: CanaryPolicy | None = None,
) -> CanaryDirective:
    policy = policy or CanaryPolicy()
    p = evidence.performance
    reasons: list[str] = []

    if p.trades < policy.minimum_trades:
        reasons.append("INSUFFICIENT_PAPER_SAMPLE")
    if p.win_rate < policy.minimum_win_rate:
        reasons.append("WIN_RATE_BELOW_GATE")
    if p.expectancy_r < policy.minimum_expectancy_r:
        reasons.append("EXPECTANCY_BELOW_GATE")
    if p.profit_factor is None or p.profit_factor < policy.minimum_profit_factor:
        reasons.append("PROFIT_FACTOR_BELOW_GATE")
    if p.max_drawdown_pct > policy.maximum_drawdown_pct:
        reasons.append("DRAWDOWN_ABOVE_GATE")
    if evidence.gross_profit_usd <= 0:
        reasons.append("NO_GROSS_PROFIT")
    elif p.fees_slippage_funding_usd / evidence.gross_profit_usd > policy.maximum_cost_share_of_gross_profit:
        reasons.append("EXECUTION_COST_SHARE_TOO_HIGH")
    if evidence.recovery_drills_passed < policy.minimum_recovery_drills:
        reasons.append("RECOVERY_DRILLS_INCOMPLETE")
    if evidence.unresolved_execution_incidents > policy.maximum_unresolved_incidents:
        reasons.append("UNRESOLVED_EXECUTION_INCIDENTS")
    if not evidence.private_adapter_verified:
        reasons.append("PRIVATE_ADAPTER_NOT_VERIFIED")
    if not evidence.secret_vault_verified:
        reasons.append("SECRET_VAULT_NOT_VERIFIED")
    if not evidence.protective_order_verified:
        reasons.append("PROTECTIVE_ORDER_PATH_NOT_VERIFIED")
    if not evidence.reconciliation_verified:
        reasons.append("RECONCILIATION_NOT_VERIFIED")

    if reasons:
        return CanaryDirective(CanaryState.BLOCKED, 0.0, tuple(reasons))
    return CanaryDirective(CanaryState.ELIGIBLE, 0.01, ())
