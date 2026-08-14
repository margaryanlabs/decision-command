from __future__ import annotations

import asyncio
import os
from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable

import asyncpg

from .autopilot_runtime import AutopilotRuntime, RuntimeHeartbeat
from .binance_listen_key import BinanceListenKeyManager
from .credential_vault import EnvCredentialVault
from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter
from .exchange_protection import BinanceProtectionExecutor, BybitProtectionExecutor, OkxProtectionExecutor
from .private_event_consumer import PrivateEventConsumer
from .private_streams import BinancePrivateStream, BybitPrivateStream, OkxPrivateStream


@dataclass(frozen=True)
class AutopilotServiceConfig:
    enabled: bool
    exchange: str
    mode: str
    session_id: str | None
    daily_loss_limit_usd: Decimal

    @classmethod
    def from_env(cls) -> "AutopilotServiceConfig":
        enabled=(os.getenv("VETO_AUTOPILOT_ENABLED") or "false").strip().lower() in {"1","true","yes"}
        exchange=(os.getenv("VETO_AUTOPILOT_EXCHANGE") or "bybit").strip().lower()
        if exchange not in {"binance","bybit","okx"}:
            raise RuntimeError("VETO_AUTOPILOT_EXCHANGE must be binance, bybit or okx.")
        mode=(os.getenv("VETO_AUTOPILOT_MODE") or "SHADOW").strip().upper()
        if mode not in {"PAPER","SHADOW","TINY_LIVE","CONTROLLED_LIVE"}:
            raise RuntimeError("Unsupported VETO_AUTOPILOT_MODE.")
        session_id=(os.getenv("VETO_AUTOPILOT_SESSION_ID") or "").strip() or None
        try:
            daily_loss=Decimal(os.getenv("VETO_AUTOPILOT_DAILY_LOSS_USD","250"))
        except Exception as exc:
            raise RuntimeError("VETO_AUTOPILOT_DAILY_LOSS_USD must be numeric.") from exc
        return cls(enabled,exchange,mode,session_id,daily_loss)


class AutopilotService:
    """Deployment bootstrap that binds private exchange truth to the VETO safety runtime.

    This service intentionally does not invent trading signals. It owns private account truth,
    protection, kill-switch enforcement and restart recovery around the existing decision engine.
    """

    def __init__(self, pool: asyncpg.Pool, config: AutopilotServiceConfig):
        self.pool=pool
        self.config=config
        self.tasks: list[asyncio.Task] = []
        self.resources=[]

    async def start(self) -> None:
        if not self.config.enabled:
            return
        vault=EnvCredentialVault(prefix=f"VETO_{self.config.exchange.upper()}")
        credentials=vault.load()
        if self.config.mode in {"TINY_LIVE","CONTROLLED_LIVE"}:
            credentials.assert_live_safe()
        consumer=PrivateEventConsumer(self.pool, session_id=self.config.session_id)
        handler=consumer.handle_raw

        if self.config.exchange == "binance":
            adapter=BinanceUsdMAdapter(credentials)
            listen=BinanceListenKeyManager(credentials)
            stream=BinancePrivateStream(listen.get, handler, testnet=credentials.testnet)
            protection=BinanceProtectionExecutor(adapter)
            self.resources.extend([adapter,listen])
            self.tasks.append(asyncio.create_task(listen.renewal_loop(handler)))
        elif self.config.exchange == "bybit":
            adapter=BybitLinearAdapter(credentials)
            stream=BybitPrivateStream(credentials,handler,testnet=credentials.testnet)
            protection=BybitProtectionExecutor(adapter)
            self.resources.append(adapter)
        else:
            adapter=OkxSwapAdapter(credentials)
            stream=OkxPrivateStream(credentials,handler,testnet=credentials.testnet)
            protection=OkxProtectionExecutor(adapter)
            self.resources.append(adapter)

        self.tasks.append(asyncio.create_task(stream.run()))
        runtime=AutopilotRuntime(
            heartbeat_provider=lambda: self._heartbeat(stream),
            halt_new_risk=self._halt,
            flatten_unprotected=lambda: self._flatten_unprotected(protection),
            interval_seconds=1.0,
        )
        self.tasks.append(asyncio.create_task(runtime.run()))

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        if self.tasks:
            await asyncio.gather(*self.tasks,return_exceptions=True)
        for resource in self.resources:
            close=getattr(resource,"close",None)
            if close:
                await close()

    async def _heartbeat(self, stream) -> RuntimeHeartbeat:
        session_id=self.config.session_id
        if not session_id:
            # No live account session is armed: private stream may run for observability, but new risk remains closed.
            return RuntimeHeartbeat(self.config.mode,stream.supervisor.fresh(),False,False,False,False,Decimal("0"),self.config.daily_loss_limit_usd,False,1,False)
        async with self.pool.acquire() as conn:
            row=await conn.fetchrow(
                """select
                  coalesce((select realized_pnl_today_usd from veto.execution_risk_snapshots where session_id=$1::uuid order by observed_at desc limit 1),0) pnl,
                  coalesce((select circuit_breaker from veto.execution_risk_snapshots where session_id=$1::uuid order by observed_at desc limit 1),true) breaker,
                  coalesce((select count(*) from veto.execution_orders where session_id=$1::uuid and status='UNKNOWN'),0) unknown,
                  coalesce((select bool_and(verified) from veto.protective_order_state where session_id=$1::uuid and position_qty>0),false) protected,
                  coalesce((select bool_and(matched) from veto.execution_reconciliation where session_id=$1::uuid and observed_at>now()-interval '15 seconds'),false) reconciled
                """,
                session_id,
            )
        pnl=Decimal(str(row["pnl"] or 0))
        return RuntimeHeartbeat(
            self.config.mode,
            stream.supervisor.fresh(),
            True,
            not bool(row["breaker"]),
            True,
            bool(row["protected"]),
            pnl,
            self.config.daily_loss_limit_usd,
            True,
            int(row["unknown"] or 0),
            bool(row["reconciled"]),
        )

    async def _halt(self, reason: str) -> None:
        if not self.config.session_id:
            return
        async with self.pool.acquire() as conn:
            await conn.execute(
                "update veto.execution_sessions set status='HALTED',halt_reason=$2 where session_id=$1::uuid and status<>'CLOSED'",
                self.config.session_id,reason,
            )

    async def _flatten_unprotected(self, protection) -> None:
        if not self.config.session_id:
            return
        async with self.pool.acquire() as conn:
            rows=await conn.fetch(
                """select symbol,side,position_qty from veto.position_ledgers
                   where session_id=$1::uuid and position_qty>0""",
                self.config.session_id,
            )
        for row in rows:
            await protection.flatten(
                symbol=str(row["symbol"]),
                side="BUY" if str(row["side"]).upper() in {"LONG","BUY"} else "SELL",
                quantity=Decimal(str(row["position_qty"])),
            )
