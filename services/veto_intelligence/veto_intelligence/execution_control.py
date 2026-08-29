from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum

from .trading_profile import TradingRiskProfile, load_profiled_numeric_policy


EXECUTION_CONTROL_VERSION = "paper-execution-control-v2"


class ExecutionMode(StrEnum):
    DISABLED = "DISABLED"
    SHADOW = "SHADOW"
    PAPER = "PAPER"


class ExecutionDecision(StrEnum):
    ACCEPT = "ACCEPT"
    BLOCK = "BLOCK"


@dataclass(frozen=True, slots=True)
class ExecutionPolicy:
    mode: ExecutionMode = ExecutionMode.DISABLED
    kill_switch: bool = True
    maximum_order_notional_usd: float = 1_000.0
    maximum_daily_notional_usd: float = 5_000.0
    minimum_decision_confidence: float = 70.0
    maximum_execution_cost_bps: float = 15.0
    minimum_fill_ratio: float = 0.99
    allowed_decisions: tuple[str, ...] = ("ENTER",)
    risk_profile: TradingRiskProfile = TradingRiskProfile.STANDARD

    def __post_init__(self) -> None:
        if self.maximum_order_notional_usd <= 0:
            raise ValueError("maximum_order_notional_usd must be positive")
        if self.maximum_daily_notional_usd <= 0:
            raise ValueError("maximum_daily_notional_usd must be positive")
        if not 0 <= self.minimum_decision_confidence <= 100:
            raise ValueError("minimum_decision_confidence must be between 0 and 100")
        if self.maximum_execution_cost_bps < 0:
            raise ValueError("maximum_execution_cost_bps cannot be negative")
        if not 0 < self.minimum_fill_ratio <= 1:
            raise ValueError("minimum_fill_ratio must be in (0, 1]")


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise RuntimeError(f"{name} must be a boolean value")


def load_execution_policy(profile: TradingRiskProfile | None = None) -> ExecutionPolicy:
    raw_mode = (os.getenv("VETO_EXECUTION_MODE") or "DISABLED").strip().upper()
    try:
        mode = ExecutionMode(raw_mode)
    except ValueError as exc:
        raise RuntimeError("VETO_EXECUTION_MODE must be DISABLED, SHADOW or PAPER") from exc

    selected, limits = load_profiled_numeric_policy(profile)
    return ExecutionPolicy(
        mode=mode,
        kill_switch=_env_bool("VETO_EXECUTION_KILL_SWITCH", True),
        maximum_order_notional_usd=limits.maximum_order_notional_usd,
        maximum_daily_notional_usd=limits.maximum_daily_notional_usd,
        minimum_decision_confidence=limits.minimum_decision_confidence,
        maximum_execution_cost_bps=limits.maximum_execution_cost_bps,
        minimum_fill_ratio=limits.minimum_fill_ratio,
        risk_profile=selected,
    )


@dataclass(frozen=True, slots=True)
class ExecutionIntent:
    decision_id: str
    instrument_id: str
    side: str
    requested_notional_usd: float
    decision_state: str
    confidence: float
    decision_created_at: datetime
    decision_expires_at: datetime
    execution_state: str
    fill_ratio: float
    execution_cost_bps: float | None
    portfolio_limit_breached: bool


@dataclass(frozen=True, slots=True)
class ExecutionGateResult:
    decision: ExecutionDecision
    reasons: tuple[str, ...]
    approved_notional_usd: float
    mode: ExecutionMode
    evaluated_at: datetime
    control_version: str = EXECUTION_CONTROL_VERSION

    @property
    def executable(self) -> bool:
        return self.decision is ExecutionDecision.ACCEPT and self.mode in {
            ExecutionMode.SHADOW,
            ExecutionMode.PAPER,
        }


def evaluate_execution_intent(
    intent: ExecutionIntent,
    policy: ExecutionPolicy,
    *,
    daily_notional_used_usd: float = 0.0,
    now: datetime | None = None,
) -> ExecutionGateResult:
    """Fail-closed deterministic gate for shadow/paper execution only.

    The risk profile only changes bounded numeric policy limits. It cannot bypass
    disabled mode, kill switch, decision/admission state, expiry, portfolio risk,
    execution-state, fill-ratio or execution-cost checks.
    """
    now = now or datetime.now(timezone.utc)
    reasons: list[str] = []
    if policy.mode is ExecutionMode.DISABLED:
        reasons.append("execution mode is disabled")
    if policy.kill_switch:
        reasons.append("global kill switch is engaged")
    if intent.requested_notional_usd <= 0:
        reasons.append("requested notional must be positive")
    if intent.decision_state not in policy.allowed_decisions:
        reasons.append(f"decision state {intent.decision_state} is not execution-eligible")
    if intent.confidence < policy.minimum_decision_confidence:
        reasons.append("decision confidence is below the execution threshold")
    if intent.decision_created_at > now:
        reasons.append("decision timestamp is in the future")
    if intent.decision_expires_at <= now:
        reasons.append("decision has expired")
    if intent.execution_state != "EXECUTABLE":
        reasons.append(f"execution assessment state is {intent.execution_state}")
    if intent.fill_ratio < policy.minimum_fill_ratio:
        reasons.append("estimated fill ratio is below policy minimum")
    if intent.execution_cost_bps is None:
        reasons.append("execution cost estimate is unavailable")
    elif intent.execution_cost_bps > policy.maximum_execution_cost_bps:
        reasons.append("estimated execution cost exceeds policy maximum")
    if intent.portfolio_limit_breached:
        reasons.append("portfolio risk limit is breached")
    if intent.requested_notional_usd > policy.maximum_order_notional_usd:
        reasons.append("requested notional exceeds per-order limit")
    if daily_notional_used_usd < 0:
        reasons.append("daily notional accounting is invalid")
    elif daily_notional_used_usd + max(intent.requested_notional_usd, 0.0) > policy.maximum_daily_notional_usd:
        reasons.append("daily notional limit would be exceeded")
    accepted = not reasons
    return ExecutionGateResult(
        decision=ExecutionDecision.ACCEPT if accepted else ExecutionDecision.BLOCK,
        reasons=tuple(reasons),
        approved_notional_usd=round(intent.requested_notional_usd, 2) if accepted else 0.0,
        mode=policy.mode,
        evaluated_at=now,
    )


def paper_fill_price(*, reference_price: float, side: str, execution_cost_bps: float) -> float:
    if reference_price <= 0:
        raise ValueError("reference_price must be positive")
    if execution_cost_bps < 0:
        raise ValueError("execution_cost_bps cannot be negative")
    normalized_side = side.upper()
    if normalized_side not in {"BUY", "SELL"}:
        raise ValueError("side must be BUY or SELL")
    multiplier = (
        1 + execution_cost_bps / 10_000
        if normalized_side == "BUY"
        else 1 - execution_cost_bps / 10_000
    )
    return round(reference_price * multiplier, 8)
