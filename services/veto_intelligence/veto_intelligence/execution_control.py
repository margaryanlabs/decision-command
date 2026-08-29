from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum

from .derivatives_policy import (
    InstrumentMode,
    MarginMode,
    estimated_liquidation_buffer_pct,
    load_derivatives_policy,
)
from .trading_profile import TradingRiskProfile, load_profiled_numeric_policy


EXECUTION_CONTROL_VERSION = "paper-execution-control-v3-derivatives"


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
    instrument_mode: InstrumentMode = InstrumentMode.PERPETUAL
    margin_mode: MarginMode = MarginMode.ISOLATED
    maximum_leverage: float = 5.0
    minimum_liquidation_buffer_pct: float = 15.0
    maximum_abs_funding_rate_bps: float = 5.0
    maximum_margin_utilization_pct: float = 35.0
    reduce_only_exits_required: bool = True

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
        if not 1 <= self.maximum_leverage <= 20:
            raise ValueError("maximum_leverage must be between 1x and 20x")
        if self.minimum_liquidation_buffer_pct < 5:
            raise ValueError("minimum_liquidation_buffer_pct must be at least 5%")
        if self.maximum_abs_funding_rate_bps < 0:
            raise ValueError("maximum_abs_funding_rate_bps cannot be negative")
        if not 0 < self.maximum_margin_utilization_pct <= 100:
            raise ValueError("maximum_margin_utilization_pct must be in (0,100]")
        if not self.reduce_only_exits_required:
            raise ValueError("reduce_only_exits_required cannot be disabled")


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
    derivatives = load_derivatives_policy(selected)
    return ExecutionPolicy(
        mode=mode,
        kill_switch=_env_bool("VETO_EXECUTION_KILL_SWITCH", True),
        maximum_order_notional_usd=limits.maximum_order_notional_usd,
        maximum_daily_notional_usd=limits.maximum_daily_notional_usd,
        minimum_decision_confidence=limits.minimum_decision_confidence,
        maximum_execution_cost_bps=limits.maximum_execution_cost_bps,
        minimum_fill_ratio=limits.minimum_fill_ratio,
        risk_profile=selected,
        instrument_mode=derivatives.instrument_mode,
        margin_mode=derivatives.margin_mode,
        maximum_leverage=derivatives.maximum_leverage,
        minimum_liquidation_buffer_pct=derivatives.minimum_liquidation_buffer_pct,
        maximum_abs_funding_rate_bps=derivatives.maximum_abs_funding_rate_bps,
        maximum_margin_utilization_pct=derivatives.maximum_margin_utilization_pct,
        reduce_only_exits_required=derivatives.reduce_only_exits_required,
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
    leverage: float = 1.0
    funding_rate_bps: float | None = None
    margin_utilization_pct: float | None = None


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

    Futures/leverage policy changes bounded structure, never authority. Admission,
    expiry, portfolio limits, route quality, execution costs and kill switches stay
    independent mandatory gates.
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

    if intent.leverage < 1:
        reasons.append("leverage is below 1x")
    elif intent.leverage > policy.maximum_leverage:
        reasons.append("leverage exceeds server policy maximum")
    if policy.instrument_mode is InstrumentMode.SPOT and intent.leverage != 1:
        reasons.append("spot execution requires 1x leverage")
    if intent.leverage >= 1:
        liquidation_buffer = estimated_liquidation_buffer_pct(intent.leverage)
        if liquidation_buffer < policy.minimum_liquidation_buffer_pct:
            reasons.append("estimated liquidation buffer is below policy minimum")
    if (
        intent.funding_rate_bps is not None
        and abs(intent.funding_rate_bps) > policy.maximum_abs_funding_rate_bps
    ):
        reasons.append("funding rate exceeds derivatives policy maximum")
    if (
        intent.margin_utilization_pct is not None
        and intent.margin_utilization_pct > policy.maximum_margin_utilization_pct
    ):
        reasons.append("margin utilization exceeds derivatives policy maximum")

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
