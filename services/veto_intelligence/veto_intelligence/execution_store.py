from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Mapping

import asyncpg

from .execution import OrderIntent, OrderReceipt


class ExecutionStore:
    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def create_session(
        self,
        *,
        environment: str,
        exchange: str,
        risk_mode: str,
        max_daily_loss_usd: Decimal,
        max_consecutive_losses: int,
        user_max_leverage: Decimal,
        requested_daily_target_usd: Decimal | None = None,
    ) -> str:
        async with self.pool.acquire() as conn:
            return str(
                await conn.fetchval(
                    """
                    insert into veto.execution_sessions(
                      environment,exchange,risk_mode,requested_daily_target_usd,
                      max_daily_loss_usd,max_consecutive_losses,user_max_leverage,status
                    ) values($1,$2,$3,$4,$5,$6,$7,'ARMED')
                    returning session_id
                    """,
                    environment,
                    exchange,
                    risk_mode,
                    requested_daily_target_usd,
                    max_daily_loss_usd,
                    max_consecutive_losses,
                    user_max_leverage,
                )
            )

    async def mark_session_running(self, session_id: str) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                "update veto.execution_sessions set status='RUNNING',halt_reason=null where session_id=$1::uuid",
                session_id,
            )

    async def halt_session(self, session_id: str, reason: str) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                "update veto.execution_sessions set status='HALTED',halt_reason=$2 where session_id=$1::uuid",
                session_id,
                reason,
            )
            await conn.execute(
                """insert into veto.execution_incidents(session_id,severity,incident_type,detail)
                   values($1::uuid,'CRITICAL','CIRCUIT_BREAKER',$2)""",
                session_id,
                reason,
            )

    async def reserve_order(self, session_id: str, exchange: str, intent: OrderIntent) -> str:
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                insert into veto.execution_orders(
                  session_id,client_order_id,exchange,symbol,side,order_type,requested_qty,
                  requested_price,requested_leverage,reduce_only,stop_loss,take_profit,status
                ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PENDING_SUBMIT')
                on conflict(client_order_id) do update set updated_at=now()
                returning execution_order_id,status,exchange_order_id
                """,
                session_id,
                intent.client_order_id,
                exchange,
                intent.symbol,
                intent.side,
                intent.order_type,
                intent.quantity,
                intent.price,
                intent.leverage,
                intent.reduce_only,
                intent.stop_loss,
                intent.take_profit,
            )
            return str(row["execution_order_id"])

    async def mark_submitted(self, execution_order_id: str, receipt: OrderReceipt) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                update veto.execution_orders set
                  exchange_order_id=$2,status=$3,submit_attempts=submit_attempts+1,
                  last_exchange_payload=$4::jsonb,submitted_at=coalesce(submitted_at,now()),
                  terminal_at=case when $3 in ('FILLED','CANCELLED','REJECTED') then now() else terminal_at end,
                  updated_at=now()
                where execution_order_id=$1::uuid
                """,
                execution_order_id,
                receipt.exchange_order_id,
                receipt.status,
                json.dumps(dict(receipt.raw), default=str),
            )

    async def mark_rejected(self, execution_order_id: str, reason: str, raw: Mapping[str, Any] | None = None) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                update veto.execution_orders set status='REJECTED',submit_attempts=submit_attempts+1,
                  rejection_reason=$2,last_exchange_payload=$3::jsonb,terminal_at=now(),updated_at=now()
                where execution_order_id=$1::uuid
                """,
                execution_order_id,
                reason,
                json.dumps(dict(raw or {}), default=str),
            )

    async def upsert_exchange_state(
        self,
        *,
        client_order_id: str,
        status: str,
        exchange_order_id: str | None,
        raw: Mapping[str, Any],
    ) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                update veto.execution_orders set status=$2,exchange_order_id=coalesce($3,exchange_order_id),
                  last_exchange_payload=$4::jsonb,
                  terminal_at=case when $2 in ('FILLED','CANCELLED','REJECTED') then coalesce(terminal_at,now()) else terminal_at end,
                  updated_at=now()
                where client_order_id=$1
                """,
                client_order_id,
                status,
                exchange_order_id,
                json.dumps(dict(raw), default=str),
            )

    async def record_fill(
        self,
        *,
        execution_order_id: str,
        fill_id: str,
        exchange: str,
        symbol: str,
        side: str,
        price: Decimal,
        qty: Decimal,
        fee: Decimal | None = None,
        fee_asset: str | None = None,
        liquidity_role: str | None = None,
        exchange_ts: datetime | None = None,
        raw: Mapping[str, Any] | None = None,
    ) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                insert into veto.execution_fills(
                  fill_id,execution_order_id,exchange,symbol,side,price,qty,fee,fee_asset,
                  liquidity_role,exchange_ts,raw
                ) values($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)
                on conflict(fill_id) do nothing
                """,
                fill_id,
                execution_order_id,
                exchange,
                symbol,
                side,
                price,
                qty,
                fee,
                fee_asset,
                liquidity_role,
                exchange_ts,
                json.dumps(dict(raw or {}), default=str),
            )

    async def risk_snapshot(
        self,
        *,
        session_id: str,
        equity_usd: Decimal,
        realized_pnl_today_usd: Decimal,
        unrealized_pnl_usd: Decimal,
        gross_notional_usd: Decimal,
        net_notional_usd: Decimal,
        margin_used_usd: Decimal,
        consecutive_losses: int,
        daily_drawdown_pct: Decimal,
        circuit_breaker: bool,
        reason: str | None,
    ) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                insert into veto.execution_risk_snapshots(
                  session_id,equity_usd,realized_pnl_today_usd,unrealized_pnl_usd,
                  gross_notional_usd,net_notional_usd,margin_used_usd,consecutive_losses,
                  daily_drawdown_pct,circuit_breaker,reason
                ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                """,
                session_id,
                equity_usd,
                realized_pnl_today_usd,
                unrealized_pnl_usd,
                gross_notional_usd,
                net_notional_usd,
                margin_used_usd,
                consecutive_losses,
                daily_drawdown_pct,
                circuit_breaker,
                reason,
            )

    async def open_orders(self, session_id: str) -> list[asyncpg.Record]:
        async with self.pool.acquire() as conn:
            return await conn.fetch(
                """
                select * from veto.execution_orders
                where session_id=$1::uuid and status in ('PENDING_SUBMIT','ACCEPTED','PARTIALLY_FILLED','UNKNOWN')
                order by created_at
                """,
                session_id,
            )

    async def session_state(self, session_id: str) -> asyncpg.Record | None:
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("select * from veto.execution_sessions where session_id=$1::uuid", session_id)
