from __future__ import annotations

import asyncio
from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable, Literal, Sequence

from .kill_switch import should_trip_kill_switch
from .live_promotion import ShadowWindow, evaluate_shadow_promotion, evaluate_tiny_live_promotion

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
    """Long-running fail-closed safety orchestrator around execution workers."""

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
                daily_loss_breached = hb.realized_pnl_today_usd <= -abs(hb.daily_loss_limit_usd)
                tripped, reason = should_trip_kill_switch(
                    private_stream_stale=not hb.private_stream_fresh,
                    reconciliation_mismatch=not hb.reconciliation_ok,
                    unprotected_position=not hb.stop_coverage_ok,
                    venue_critical=not hb.venue_healthy,
                    daily_loss_breached=daily_loss_breached,
                    proof_revoked=not hb.proof_eligible,
                    unknown_order_count=hb.unknown_orders,
                )
                if not hb.stop_coverage_ok:
                    await self.halt_new_risk("PROTECTION_COVERAGE_LOST")
                    await self.flatten_unprotected()
                elif tripped:
                    await self.halt_new_risk(reason or "GLOBAL_KILL_SWITCH")
                elif not hb.market_fresh or not hb.account_fresh:
                    await self.halt_new_risk("STALE_OBSERVED_STATE")
                await asyncio.sleep(self.interval_seconds)
        finally:
            self.running = False


def next_shadow_mode(current: RuntimeMode, windows: Sequence[ShadowWindow]) -> RuntimeMode:
    if current not in {"PAPER", "SHADOW"}:
        return current
    verdict = evaluate_shadow_promotion(windows)
    return "TINY_LIVE" if verdict.eligible and verdict.stage == "TINY_LIVE" else current


def next_tiny_live_mode(
    current: RuntimeMode,
    *,
    trades: int,
    net_pnl_usd: Decimal,
    max_drawdown_pct: Decimal,
    incidents: int,
) -> RuntimeMode:
    if current != "TINY_LIVE":
        return current
    verdict = evaluate_tiny_live_promotion(
        trades=trades,
        net_pnl_usd=net_pnl_usd,
        max_drawdown_pct=max_drawdown_pct,
        incidents=incidents,
    )
    return "CONTROLLED_LIVE" if verdict.eligible and verdict.stage == "CONTROLLED_LIVE" else current
