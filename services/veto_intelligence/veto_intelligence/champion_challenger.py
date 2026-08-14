from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

Role = Literal["CHAMPION", "CHALLENGER", "REJECTED", "INSUFFICIENT"]
Action = Literal["KEEP", "PROMOTE", "DEMOTE", "REVOKE", "NO_CHANGE"]


@dataclass(frozen=True)
class StrategyStatus:
    role: Role
    eval_n: int
    eval_mean_bps: Decimal
    eval_win_rate: Decimal
    stability_ratio: Decimal
    recent_mean_bps: Decimal | None = None
    max_drawdown_bps: Decimal | None = None


@dataclass(frozen=True)
class TransitionDecision:
    action: Action
    next_role: Role
    reason: str


def evaluate_transition(
    status: StrategyStatus,
    *,
    min_eval_n: int = 100,
    min_eval_mean_bps: Decimal = Decimal("1"),
    min_win_rate: Decimal = Decimal("0.50"),
    min_stability: Decimal = Decimal("0.70"),
    revoke_recent_mean_bps: Decimal = Decimal("0"),
    max_drawdown_bps: Decimal = Decimal("150"),
) -> TransitionDecision:
    """Fail-closed promotion/revocation state machine.

    Promotion is evidence-based. Revocation is intentionally asymmetric and faster:
    a champion that degrades can lose status before a challenger would be promoted.
    """
    recent = status.recent_mean_bps
    drawdown = status.max_drawdown_bps
    degraded = (recent is not None and recent <= revoke_recent_mean_bps) or (
        drawdown is not None and drawdown > max_drawdown_bps
    )
    if status.role == "CHAMPION" and degraded:
        return TransitionDecision("REVOKE", "REJECTED", "Champion revoked because recent edge or drawdown breached safety limits.")
    qualifies = (
        status.eval_n >= min_eval_n
        and status.eval_mean_bps >= min_eval_mean_bps
        and status.eval_win_rate >= min_win_rate
        and status.stability_ratio >= min_stability
        and not degraded
    )
    if status.role == "CHALLENGER" and qualifies:
        return TransitionDecision("PROMOTE", "CHAMPION", "Challenger passed independent evaluation and stability thresholds.")
    if status.role == "CHAMPION" and qualifies:
        return TransitionDecision("KEEP", "CHAMPION", "Champion retains independent positive evidence.")
    if status.role == "CHAMPION" and not qualifies:
        return TransitionDecision("DEMOTE", "CHALLENGER", "Champion no longer clears full promotion thresholds.")
    if status.role in {"REJECTED", "INSUFFICIENT"} and qualifies:
        return TransitionDecision("PROMOTE", "CHALLENGER", "Evidence improved; strategy may re-enter shadow challenger evaluation only.")
    return TransitionDecision("NO_CHANGE", status.role, "No status transition is justified by current evidence.")
