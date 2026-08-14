from __future__ import annotations

import asyncio
from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable, Literal

from .fault_injection import FaultInjectionHarness
from .kill_switch import KillSwitchInput, evaluate_kill_switch
from .promotion_gate import PromotionEvidence, evaluate_promotion

RuntimeMode = Literal["PAPER", "SHADOW", "TINY_LIVE", "CONTROLLED_LIVE"]


@dataclass(frozen=True)
class RuntimeHeartbeat:
    mode: RuntimeMode
    private_stream_fresh: bool
    market_fresh: bool
    account_fresh: bool
    venue_healthy: bool
    stop_coverage_ok: bool
    realized_pnl_today_usd: Decimal
    daily_loss_limit_usd: Decimal
    proof_eligible: bool
    unknown_orders: int
    reconciliation_ok: bool


class AutopilotRuntime:
    """Long-running safety orchestrator around strategy/execution workers.

    It does not generate alpha. It continuously decides whether the execution plane is allowed to
    accept new risk. Any uncertainty is resolved fail-closed.
    """

    def __init__(
        self,
        *,
        heartbeat_provider: Callable[[], Awaitable[RuntimeHeartbeat]],
        halt_new_risk: Callable[[str], Awaitable[None]],
        flatten_unprotected: Callable[[], Awaitable[None]],
        interval_seconds: float = 1.0,
    ):
        self.heartbeat_provider = heartbeat_provider
        self.halt_new_risk = halt_new_risk
        self.flatten_unprotected = flatten_unprotected
        self.interval_seconds = interval_seconds
        self.running = False

    async def run(self) -> None:
        self.running = True
        try:
            while True:
                hb = await self.heartbeat_provider()
                kill = evaluate_kill_switch(KillSwitchInput(
                    private_stream_fresh=hb.private_stream_fresh,
                    reconciliation_ok=hb.reconciliation_ok,
                    stop_coverage_ok=hb.stop_coverage_ok,
                    venue_critical=not hb.venue_healthy,
                    proof_eligible=hb.proof_eligible,
                    unknown_orders=hb.unknown_orders,
                    realized_pnl_today_usd=hb.realized_pnl_today_usd,
                    daily_loss_limit_usd=hb.daily_loss_limit_usd,
                ))
                if not hb.stop_coverage_ok:
                    await self.halt_new_risk("PROTECTION_COVERAGE_LOST")
                    await self.flatten_unprotected()
                elif kill.tripped:
                    await self.halt_new_risk(kill.reason or "GLOBAL_KILL_SWITCH")
                elif not hb.market_fresh or not hb.account_fresh:
                    await self.halt_new_risk("STALE_OBSERVED_STATE")
                await asyncio.sleep(self.interval_seconds)
        finally:
            self.running = False


def next_runtime_mode(current: RuntimeMode, evidence: PromotionEvidence) -> RuntimeMode:
    promotion = evaluate_promotion(evidence)
    if current in {"PAPER", "SHADOW"}:
        return "TINY_LIVE" if promotion.stage == "TINY_LIVE" else current
    if current == "TINY_LIVE":
        return "CONTROLLED_LIVE" if promotion.stage == "CONTROLLED_LIVE" else current
    return current
