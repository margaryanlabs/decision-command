from __future__ import annotations

import os
from dataclasses import dataclass
from enum import StrEnum

from .execution_control import ExecutionMode, ExecutionPolicy


BOT_CONTROL_VERSION = "bot-control-v1"


class BotMode(StrEnum):
    SIGNAL_ONLY = "SIGNAL_ONLY"
    ALGORITHMIC_PAPER = "ALGORITHMIC_PAPER"
    EXECUTION_AGENT = "EXECUTION_AGENT"
    GUARDED_LIVE = "GUARDED_LIVE"


class BotState(StrEnum):
    OBSERVE = "OBSERVE"
    READY = "READY"
    WAIT = "WAIT"
    BLOCKED = "BLOCKED"
    LOCKED = "LOCKED"


@dataclass(frozen=True, slots=True)
class BotPolicy:
    mode: BotMode = BotMode.SIGNAL_ONLY
    kill_switch: bool = True
    live_execution_enabled: bool = False
    maximum_order_notional_usd: float = 1_000.0
    maximum_daily_notional_usd: float = 5_000.0
    minimum_decision_confidence: float = 70.0
    maximum_execution_cost_bps: float = 15.0
    minimum_fill_ratio: float = 0.99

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


@dataclass(frozen=True, slots=True)
class BotReadiness:
    market_observed: bool
    market_fresh: bool
    safety_trusted: bool
    safety_clean: bool
    admission_trusted: bool
    admission_action: str | None
    account_observed: bool
    model_eligible: bool
    route_healthy: bool
    reconciliation_healthy: bool
    adapter_trading_enabled: bool = False
    live_transport_available: bool = False
    live_armed: bool = False


@dataclass(frozen=True, slots=True)
class BotControlDecision:
    requested_mode: BotMode
    effective_state: BotState
    signal: str
    reasons: tuple[str, ...]
    execution_mode: ExecutionMode
    can_emit_signal: bool
    can_paper_execute: bool
    can_live_execute: bool
    uses_adaptive_execution: bool
    control_version: str = BOT_CONTROL_VERSION

    @property
    def has_money_authority(self) -> bool:
        return self.can_live_execute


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


def load_bot_policy() -> BotPolicy:
    raw_mode = (os.getenv("VETO_BOT_MODE") or BotMode.SIGNAL_ONLY.value).strip().upper()
    try:
        mode = BotMode(raw_mode)
    except ValueError as exc:
        allowed = ", ".join(item.value for item in BotMode)
        raise RuntimeError(f"VETO_BOT_MODE must be one of: {allowed}") from exc
    try:
        return BotPolicy(
            mode=mode,
            kill_switch=_env_bool("VETO_BOT_KILL_SWITCH", True),
            live_execution_enabled=_env_bool("VETO_LIVE_EXECUTION_ENABLED", False),
            maximum_order_notional_usd=float(os.getenv("VETO_MAX_ORDER_NOTIONAL_USD", "1000")),
            maximum_daily_notional_usd=float(os.getenv("VETO_MAX_DAILY_NOTIONAL_USD", "5000")),
            minimum_decision_confidence=float(os.getenv("VETO_MIN_EXECUTION_CONFIDENCE", "70")),
            maximum_execution_cost_bps=float(os.getenv("VETO_MAX_EXECUTION_COST_BPS", "15")),
            minimum_fill_ratio=float(os.getenv("VETO_MIN_FILL_RATIO", "0.99")),
        )
    except ValueError as exc:
        raise RuntimeError("VETO bot numeric policy values are invalid") from exc


def execution_policy_for_bot(policy: BotPolicy, decision: BotControlDecision) -> ExecutionPolicy:
    """Map bot authority onto the existing deterministic paper/shadow execution gate.

    Guarded live intentionally maps to DISABLED here. A separate live transport must
    exist and pass the live gates before exchange order authority can ever be added.
    """
    if decision.can_paper_execute:
        execution_mode = ExecutionMode.PAPER
    elif policy.mode is BotMode.EXECUTION_AGENT and decision.effective_state is BotState.WAIT:
        execution_mode = ExecutionMode.SHADOW
    else:
        execution_mode = ExecutionMode.DISABLED
    return ExecutionPolicy(
        mode=execution_mode,
        kill_switch=policy.kill_switch,
        maximum_order_notional_usd=policy.maximum_order_notional_usd,
        maximum_daily_notional_usd=policy.maximum_daily_notional_usd,
        minimum_decision_confidence=policy.minimum_decision_confidence,
        maximum_execution_cost_bps=policy.maximum_execution_cost_bps,
        minimum_fill_ratio=policy.minimum_fill_ratio,
    )


def _signal_from_admission(action: str | None) -> str:
    normalized = (action or "").upper()
    if normalized == "ENTER_LONG":
        return "LONG"
    if normalized == "ENTER_SHORT":
        return "SHORT"
    if normalized == "VETO":
        return "VETO"
    return "WAIT"


def _execution_reasons(readiness: BotReadiness, *, kill_switch: bool) -> list[str]:
    reasons: list[str] = []
    if kill_switch:
        reasons.append("global bot kill switch is engaged")
    if not readiness.market_observed:
        reasons.append("market context is not observed")
    elif not readiness.market_fresh:
        reasons.append("market context is stale")
    if not readiness.safety_trusted:
        reasons.append("market safety is not trusted or fresh")
    elif not readiness.safety_clean:
        reasons.append("market safety is not CLEAN")
    if not readiness.admission_trusted:
        reasons.append("trade admission is not trusted or fresh")
    if _signal_from_admission(readiness.admission_action) not in {"LONG", "SHORT"}:
        reasons.append("trade admission does not authorize an entry direction")
    if not readiness.account_observed:
        reasons.append("portfolio equity and exposure are not observed")
    if not readiness.model_eligible:
        reasons.append("model or playbook is not execution-eligible")
    if not readiness.route_healthy:
        reasons.append("venue route is degraded or unavailable")
    if not readiness.reconciliation_healthy:
        reasons.append("execution reconciliation is not healthy")
    return reasons


def evaluate_bot_mode(readiness: BotReadiness, policy: BotPolicy) -> BotControlDecision:
    """Derive bot authority without ever upgrading a weak decision into execution.

    SIGNAL_ONLY may surface a directional observation. Every execution-capable mode
    is fail-closed on market, safety, admission, portfolio, model, route and
    reconciliation evidence. GUARDED_LIVE additionally requires a real trading
    adapter, a live transport, explicit policy enablement and an operator arm.
    """
    signal = _signal_from_admission(readiness.admission_action)
    can_emit_signal = readiness.market_observed and readiness.market_fresh and readiness.admission_trusted

    if policy.mode is BotMode.SIGNAL_ONLY:
        reasons: list[str] = []
        if not can_emit_signal:
            reasons.append("signal waits for fresh observed market and admission evidence")
        if signal in {"WAIT", "VETO"}:
            reasons.append(f"admission state is {signal}")
        return BotControlDecision(
            policy.mode,
            BotState.OBSERVE if can_emit_signal else BotState.WAIT,
            signal,
            tuple(reasons),
            ExecutionMode.DISABLED,
            can_emit_signal,
            False,
            False,
            False,
        )

    reasons = _execution_reasons(readiness, kill_switch=policy.kill_switch)
    if policy.mode in {BotMode.ALGORITHMIC_PAPER, BotMode.EXECUTION_AGENT}:
        ready = not reasons
        return BotControlDecision(
            policy.mode,
            BotState.READY if ready else BotState.WAIT,
            signal,
            tuple(reasons),
            ExecutionMode.PAPER if ready else (ExecutionMode.SHADOW if policy.mode is BotMode.EXECUTION_AGENT else ExecutionMode.DISABLED),
            can_emit_signal,
            ready,
            False,
            policy.mode is BotMode.EXECUTION_AGENT,
        )

    live_reasons = list(reasons)
    if not policy.live_execution_enabled:
        live_reasons.append("live execution is disabled by server policy")
    if not readiness.adapter_trading_enabled:
        live_reasons.append("no exchange adapter has trading authority")
    if not readiness.live_transport_available:
        live_reasons.append("live order transport is not installed")
    if not readiness.live_armed:
        live_reasons.append("operator live session is not armed")
    ready_live = not live_reasons
    return BotControlDecision(
        policy.mode,
        BotState.READY if ready_live else BotState.LOCKED,
        signal,
        tuple(live_reasons),
        ExecutionMode.DISABLED,
        can_emit_signal,
        False,
        ready_live,
        True,
    )
