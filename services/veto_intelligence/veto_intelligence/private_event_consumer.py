from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Mapping

import asyncpg

from .private_event_normalizer import normalize_private_event


class PrivateEventConsumer:
    """Persist normalized private exchange events and update execution truth."""

    def __init__(self, pool: asyncpg.Pool, *, session_id: str, exchange: str):
        self.pool = pool
        self.session_id = session_id
        self.exchange = exchange

    async def handle(self, event: Mapping[str, object]) -> None:
        if event.get("type") == "stream_incident":
            await self._record_incident("PRIVATE_STREAM", str(event.get("detail", "private stream incident")), critical=True)
            return
        normalized = normalize_private_event(event)
        now = datetime.now(timezone.utc)
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    """insert into veto.private_execution_events(session_id,exchange,event_type,symbol,event_ts,payload)
                       values($1::uuid,$2,$3,$4,$5,$6::jsonb)""",
                    self.session_id,self.exchange,normalized.kind,normalized.symbol,
                    normalized.event_ts or now,json.dumps(asdict(normalized),default=str),
                )
                await conn.execute(
                    """insert into veto.private_stream_state(session_id,exchange,connected,authenticated,last_event_at,status,updated_at)
                       values($1::uuid,$2,true,true,$3,'LIVE',now())
                       on conflict(session_id,exchange) do update
                       set connected=true,authenticated=true,last_event_at=excluded.last_event_at,status='LIVE',updated_at=now()""",
                    self.session_id,self.exchange,normalized.event_ts or now,
                )
                if normalized.kind == "FILL": await self._persist_fill(conn,normalized)
                elif normalized.kind == "POSITION": await self._persist_position(conn,normalized)
                elif normalized.kind == "ORDER": await self._persist_order(conn,normalized)
                elif normalized.kind == "ACCOUNT": await self._persist_account(conn,normalized)

    async def _persist_fill(self, conn: asyncpg.Connection, event: Any) -> None:
        if not event.symbol or event.fill_qty is None or event.fill_price is None: return
        execution_order_id=None
        if event.client_order_id:
            execution_order_id=await conn.fetchval("select execution_order_id from veto.execution_orders where client_order_id=$1",event.client_order_id)
        if execution_order_id:
            fill_id=event.fill_id or f"{self.exchange}:{event.exchange_order_id}:{event.event_ts.timestamp() if event.event_ts else 'na'}"
            await conn.execute(
                """insert into veto.execution_fills(fill_id,execution_order_id,exchange,symbol,side,price,qty,fee,fee_asset,exchange_ts,raw)
                   values($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) on conflict(fill_id) do nothing""",
                fill_id,execution_order_id,self.exchange,event.symbol,event.side or "UNKNOWN",event.fill_price,event.fill_qty,
                event.fee,event.fee_asset,event.event_ts,json.dumps(event.raw,default=str),
            )
        realized=event.realized_pnl or Decimal("0"); fee=event.fee or Decimal("0"); funding=event.funding or Decimal("0")
        if realized != 0 or fee != 0 or funding != 0:
            await conn.execute(
                """insert into veto.position_ledgers(session_id,exchange,symbol,event_ts,realized_pnl_usd,fee_usd,funding_usd,net_realized_pnl_usd,raw)
                   values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)""",
                self.session_id,self.exchange,event.symbol,event.event_ts or datetime.now(timezone.utc),
                realized,fee,funding,realized-fee-funding,json.dumps(event.raw,default=str),
            )

    async def _persist_position(self, conn: asyncpg.Connection, event: Any) -> None:
        if not event.symbol: return
        await conn.execute(
            """insert into veto.execution_position_snapshots(session_id,exchange,symbol,side,qty,entry_price,mark_price,liquidation_price,unrealized_pnl,observed_at,raw)
               values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)""",
            self.session_id,self.exchange,event.symbol,event.side,event.position_qty,event.entry_price,event.mark_price,
            event.liquidation_price,event.unrealized_pnl,event.event_ts or datetime.now(timezone.utc),json.dumps(event.raw,default=str),
        )

    async def _persist_order(self, conn: asyncpg.Connection, event: Any) -> None:
        if not event.client_order_id: return
        await conn.execute(
            """update veto.execution_orders set status=coalesce($2,status),exchange_order_id=coalesce($3,exchange_order_id),
               last_exchange_payload=$4::jsonb,updated_at=now(),terminal_at=case when $2 in ('FILLED','CANCELLED','REJECTED') then coalesce(terminal_at,now()) else terminal_at end
               where client_order_id=$1""",
            event.client_order_id,event.order_status,event.exchange_order_id,json.dumps(event.raw,default=str),
        )

    async def _persist_account(self, conn: asyncpg.Connection, event: Any) -> None:
        if event.equity is None: return
        await conn.execute(
            """insert into veto.execution_account_snapshots(session_id,exchange,equity_usd,available_balance_usd,margin_balance_usd,observed_at,raw)
               values($1::uuid,$2,$3,$4,$5,$6,$7::jsonb)""",
            self.session_id,self.exchange,event.equity,event.available_balance,event.margin_balance,
            event.event_ts or datetime.now(timezone.utc),json.dumps(event.raw,default=str),
        )

    async def _record_incident(self, incident_type: str, detail: str, *, critical: bool) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                "insert into veto.execution_incidents(session_id,severity,incident_type,exchange,detail) values($1::uuid,$2,$3,$4,$5)",
                self.session_id,"CRITICAL" if critical else "WARN",incident_type,self.exchange,detail,
            )
            await conn.execute(
                """insert into veto.private_stream_state(session_id,exchange,connected,authenticated,last_event_at,status,detail,updated_at)
                   values($1::uuid,$2,false,false,null,'STALE',$3,now())
                   on conflict(session_id,exchange) do update set connected=false,authenticated=false,status='STALE',detail=excluded.detail,updated_at=now()""",
                self.session_id,self.exchange,detail,
            )
