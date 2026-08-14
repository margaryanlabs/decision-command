from __future__ import annotations

import asyncio
import os
from dataclasses import dataclass, replace
from decimal import Decimal

import asyncpg

from .account_rest_fallback import AccountRestFallback
from .autopilot_runtime import AutopilotRuntime, RuntimeHeartbeat
from .binance_listen_key import BinanceListenKeyManager
from .credential_vault import EnvironmentCredentialProvider, assert_live_credential_policy
from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter
from .exchange_protection import ExchangeProtectionManager
from .exchange_reconciliation_loop import ExchangeReconciliationLoop
from .private_event_consumer import PrivateEventConsumer
from .private_streams import BinancePrivateStream, BybitPrivateStream, OkxPrivateStream
from .protection_verifier import ProtectionVerifierLoop
from .restart_bootstrap import enforce_restart_bootstrap


@dataclass(frozen=True)
class AutopilotServiceConfig:
    enabled: bool
    exchange: str
    mode: str
    session_id: str | None
    credential_alias: str
    daily_loss_limit_usd: Decimal

    @classmethod
    def from_env(cls) -> "AutopilotServiceConfig":
        enabled=(os.getenv("VETO_AUTOPILOT_ENABLED") or "false").strip().lower() in {"1","true","yes"}
        exchange=(os.getenv("VETO_AUTOPILOT_EXCHANGE") or "bybit").strip().lower()
        if exchange not in {"binance","bybit","okx"}: raise RuntimeError("VETO_AUTOPILOT_EXCHANGE must be binance, bybit or okx.")
        mode=(os.getenv("VETO_AUTOPILOT_MODE") or "SHADOW").strip().upper()
        if mode not in {"PAPER","SHADOW","TINY_LIVE","CONTROLLED_LIVE"}: raise RuntimeError("Unsupported VETO_AUTOPILOT_MODE.")
        session_id=(os.getenv("VETO_AUTOPILOT_SESSION_ID") or "").strip() or None
        alias=(os.getenv("VETO_AUTOPILOT_CREDENTIAL_ALIAS") or "default").strip() or "default"
        try: daily_loss=Decimal(os.getenv("VETO_AUTOPILOT_DAILY_LOSS_USD","250"))
        except Exception as exc: raise RuntimeError("VETO_AUTOPILOT_DAILY_LOSS_USD must be numeric.") from exc
        if enabled and mode in {"TINY_LIVE","CONTROLLED_LIVE"} and not session_id:
            raise RuntimeError("VETO_AUTOPILOT_SESSION_ID is required for live capital stages.")
        return cls(enabled,exchange,mode,session_id,alias,daily_loss)


class AutopilotService:
    """Binds private exchange truth, reconciliation, account fallback, protection and kill-switch enforcement."""

    def __init__(self, pool: asyncpg.Pool, config: AutopilotServiceConfig):
        self.pool=pool; self.config=config; self.tasks=[]; self.resources=[]
        self.adapter=None; self.protection=ExchangeProtectionManager(); self.worker_key=f"autopilot:{config.exchange}"

    async def start(self) -> None:
        if not self.config.enabled: return
        if not self.config.session_id:
            session_id=await self._create_shadow_session()
            self.config=replace(self.config,session_id=session_id)
        assert self.config.session_id
        await self._worker_state("STARTING",False,"loading credentials")
        provider=EnvironmentCredentialProvider()
        credentials=await provider.load(self.config.exchange,self.config.credential_alias)
        if self.config.mode in {"TINY_LIVE","CONTROLLED_LIVE"}: assert_live_credential_policy(credentials)
        consumer=PrivateEventConsumer(self.pool,session_id=self.config.session_id,exchange=self.config.exchange)
        handler=consumer.handle
        if self.config.exchange=="binance":
            self.adapter=BinanceUsdMAdapter(credentials); listen=BinanceListenKeyManager(credentials)
            stream=BinancePrivateStream(listen.get,handler,testnet=credentials.testnet)
            self.resources.extend([self.adapter,listen]); self.tasks.append(asyncio.create_task(listen.renewal_loop(handler)))
        elif self.config.exchange=="bybit":
            self.adapter=BybitLinearAdapter(credentials); stream=BybitPrivateStream(credentials,handler,testnet=credentials.testnet); self.resources.append(self.adapter)
        else:
            self.adapter=OkxSwapAdapter(credentials); stream=OkxPrivateStream(credentials,handler,testnet=credentials.testnet); self.resources.append(self.adapter)

        await self._worker_state("RECOVERING",False,"private truth starting; reconciliation required")
        self.tasks.append(asyncio.create_task(stream.run()))
        reconciler=ExchangeReconciliationLoop(self.pool,session_id=self.config.session_id,exchange=self.config.exchange,adapter=self.adapter)
        verifier=ProtectionVerifierLoop(self.pool,session_id=self.config.session_id,exchange=self.config.exchange,adapter=self.adapter)
        account_fallback=AccountRestFallback(self.pool,session_id=self.config.session_id,exchange=self.config.exchange,adapter=self.adapter)
        await account_fallback.persist(await account_fallback.fetch_once())
        await reconciler.persist(await reconciler.reconcile_once())
        await verifier.cleanup_stale()
        try: await verifier.verify_once()
        except Exception: pass
        bootstrap=await enforce_restart_bootstrap(self.pool,self.config.session_id)
        await self._worker_state(
            "RUNNING" if bootstrap.can_resume else "HALTED",bootstrap.can_resume,
            "restart bootstrap clean" if bootstrap.can_resume else "; ".join(bootstrap.reasons),
        )
        self.tasks.extend([
            asyncio.create_task(reconciler.run()),
            asyncio.create_task(verifier.run()),
            asyncio.create_task(account_fallback.run()),
        ])
        runtime=AutopilotRuntime(
            heartbeat_provider=lambda:self._heartbeat(stream),
            halt_new_risk=self._halt,
            flatten_unprotected=self._flatten_unprotected,
            interval_seconds=1.0,
        )
        self.tasks.append(asyncio.create_task(runtime.run()))

    async def stop(self) -> None:
        for task in self.tasks: task.cancel()
        if self.tasks: await asyncio.gather(*self.tasks,return_exceptions=True)
        for resource in self.resources:
            close=getattr(resource,"close",None)
            if close: await close()
        if self.config.enabled and self.config.session_id:
            await self._worker_state("STOPPED",False,"worker stopped")

    async def _create_shadow_session(self) -> str:
        if self.config.mode not in {"PAPER","SHADOW"}:
            raise RuntimeError("Automatic session creation is restricted to PAPER/SHADOW.")
        async with self.pool.acquire() as conn:
            value=await conn.fetchval(
                """insert into veto.execution_sessions(environment,exchange,risk_mode,max_daily_loss_usd,max_consecutive_losses,user_max_leverage,status)
                   values($1,$2,'CONSERVATIVE',$3,3,3,'ARMED') returning session_id""",
                self.config.mode,self.config.exchange,self.config.daily_loss_limit_usd,
            )
        return str(value)

    async def _heartbeat(self, stream) -> RuntimeHeartbeat:
        assert self.config.session_id
        async with self.pool.acquire() as conn:
            row=await conn.fetchrow(
                """select
                  coalesce((select net_realized_pnl_usd from veto.execution_daily_realized_pnl where session_id=$1::uuid and trading_day=date_trunc('day',now()) order by trading_day desc limit 1),0) pnl,
                  coalesce((select circuit_breaker from veto.execution_risk_snapshots where session_id=$1::uuid order by observed_at desc limit 1),false) breaker,
                  coalesce((select count(*) from veto.execution_orders where session_id=$1::uuid and status='UNKNOWN'),0) unknown,
                  coalesce((select bool_and(stop_verified and not incident_open and covered_qty>=position_qty) from veto.protective_order_state where session_id=$1::uuid and position_qty>0),true) protected,
                  coalesce((select not mismatch from veto.execution_reconciliation where session_id=$1::uuid and checked_at>now()-interval '15 seconds' order by checked_at desc limit 1),false) reconciled,
                  coalesce((select observed_at>now()-interval '20 seconds' from veto.execution_account_snapshots where session_id=$1::uuid order by observed_at desc limit 1),false) account_fresh,
                  coalesce((select verdict='PROVEN' from public.veto_proof_edge_latest order by generated_at desc limit 1),false) proof_eligible
                """,self.config.session_id,
            )
        proof_eligible=True if self.config.mode in {"PAPER","SHADOW"} else bool(row["proof_eligible"])
        await self._worker_heartbeat()
        return RuntimeHeartbeat(
            self.config.mode,stream.supervisor.fresh(),True,bool(row["account_fresh"]),not bool(row["breaker"]),
            bool(row["protected"]),Decimal(str(row["pnl"] or 0)),self.config.daily_loss_limit_usd,
            proof_eligible,int(row["unknown"] or 0),bool(row["reconciled"]),
        )

    async def _halt(self, reason: str) -> None:
        assert self.config.session_id
        async with self.pool.acquire() as conn:
            await conn.execute("update veto.execution_sessions set status='HALTED',halt_reason=$2 where session_id=$1::uuid and status<>'CLOSED'",self.config.session_id,reason)
            await conn.execute("update veto.kill_switch_state set active=true,reason=$1,activated_at=coalesce(activated_at,now()),updated_at=now() where singleton=true",reason)
        await self._worker_state("HALTED",False,reason)

    async def _flatten_unprotected(self) -> None:
        assert self.config.session_id and self.adapter is not None
        async with self.pool.acquire() as conn:
            rows=await conn.fetch(
                """select distinct on(exchange,symbol) exchange,symbol,side,qty
                   from veto.execution_position_snapshots where session_id=$1::uuid and qty<>0
                   order by exchange,symbol,observed_at desc""",self.config.session_id,
            )
        for row in rows:
            await self.protection.flatten(
                adapter=self.adapter,symbol=str(row["symbol"]),position_side=str(row["side"]),quantity=abs(Decimal(str(row["qty"]))),
            )

    async def _worker_state(self,status:str,bootstrap_ok:bool,detail:str) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.autopilot_worker_state(worker_key,session_id,exchange,mode,status,bootstrap_ok,bootstrap_detail,last_heartbeat_at,updated_at)
                   values($1,$2::uuid,$3,$4,$5,$6,$7,now(),now())
                   on conflict(worker_key) do update set session_id=excluded.session_id,exchange=excluded.exchange,mode=excluded.mode,
                     status=excluded.status,bootstrap_ok=excluded.bootstrap_ok,bootstrap_detail=excluded.bootstrap_detail,last_heartbeat_at=now(),updated_at=now()""",
                self.worker_key,self.config.session_id,self.config.exchange,self.config.mode,status,bootstrap_ok,detail,
            )

    async def _worker_heartbeat(self) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute("update veto.autopilot_worker_state set last_heartbeat_at=now(),updated_at=now() where worker_key=$1",self.worker_key)
