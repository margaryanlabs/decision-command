from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from .autonomy_orchestrator import AutonomyDecision
from .bot_control import BotMode
from .execution_control import (
    ExecutionGateResult,
    ExecutionIntent,
    ExecutionPolicy,
    evaluate_execution_intent,
)
from .execution_router import ExecutionPlan


AUTONOMY_EXECUTION_BRIDGE_VERSION = "autonomy-execution-bridge-v1"


@dataclass(frozen=True, slots=True)
class AutonomyExecutionEnvelope:
    intent: ExecutionIntent
    gate: ExecutionGateResult
    autonomy_state: str
    bridge_version: str = AUTONOMY_EXECUTION_BRIDGE_VERSION

    @property
    def paper_executable(self) -> bool:
        return self.autonomy_state == "READY" and self.gate.executable


def _normalized_confidence(value: float) -> float:
    if 0.0 <= value <= 1.0:
        return value * 100.0
    return max(0.0, min(100.0, value))


def build_autonomy_execution_envelope(
    decision: AutonomyDecision,
    execution: ExecutionPlan,
    *,
    requested_mode: BotMode,
    decision_id: str,
    instrument_id: str,
    side: str,
    confidence: float,
    decision_created_at: datetime,
    decision_expires_at: datetime,
    policy: ExecutionPolicy,
    daily_notional_used_usd: float = 0.0,
    now: datetime | None = None,
) -> AutonomyExecutionEnvelope:
    """Convert an in-memory autonomy result into the deterministic V101 paper gate.

    Runtime persistence is handled separately by ``autonomy_paper_runner`` using
    immutable V161/V163 lineage. Both paths are deliberately one-way authority
    bridges: they can preserve or reduce upstream authority, never upgrade it.
    Neither path grants live-exchange authority.
    """
    now = now or datetime.now(timezone.utc)
    normalized_side = side.strip().upper()
    if normalized_side not in {"BUY", "SELL"}:
        raise ValueError("side must be BUY or SELL")

    order = decision.algorithmic_order
    agent = decision.execution_agent
    upstream_ready = decision.state == "READY" and order is not None and order.paper_executable
    if requested_mode is BotMode.EXECUTION_AGENT:
        upstream_ready = upstream_ready and agent is not None and agent.paper_executable
    elif requested_mode is BotMode.GUARDED_LIVE:
        upstream_ready = False

    requested_notional = float(order.notional_usd) if order is not None else 0.0
    fill_ratio = 0.0
    if requested_notional > 0:
        fill_ratio = max(0.0, min(1.0, execution.routable_notional_usd / requested_notional))

    intent = ExecutionIntent(
        decision_id=decision_id,
        instrument_id=instrument_id,
        side=normalized_side,
        requested_notional_usd=max(requested_notional, 1e-9),
        decision_state="ENTER" if upstream_ready else "WAIT",
        confidence=_normalized_confidence(confidence),
        decision_created_at=decision_created_at,
        decision_expires_at=decision_expires_at,
        execution_state="EXECUTABLE" if upstream_ready else "WAIT",
        fill_ratio=fill_ratio,
        execution_cost_bps=execution.weighted_cost_bps,
        portfolio_limit_breached=(
            decision.portfolio is not None and decision.portfolio.state in {"WAIT", "VETO"}
        ),
    )
    gate = evaluate_execution_intent(
        intent,
        policy,
        daily_notional_used_usd=daily_notional_used_usd,
        now=now,
    )
    return AutonomyExecutionEnvelope(intent, gate, decision.state)
