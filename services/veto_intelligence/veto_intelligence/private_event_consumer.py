from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from decimal import Decimal
from typing import Mapping

import asyncpg

from .private_event_normalizer import (
    FillEvent,
    PositionEvent,
    PrivateEvent,
    normalize_binance,
    normalize_bybit,
    normalize_okx,
)


class PrivateEventConsumer:
    """Persist normalized private venue events and promote them into execution truth."""

    def __init__(self, pool: asyncpg.Pool, *, session_id: str, exchange: str):
        self.pool = pool
        self.session_id = session_id
        self.exchange = exchange

    def _normalize(self, envelope: Mapping[str, object]):
        payload = envelope.get("payload")
        raw = payload if isinstance(payload, Mapping) else envelope
        exchange = str(envelope.get("exchange") or self.exchange).lower()
        if exchange == "binance":
            return tuple(normalize_binance(raw))
        if exchange == "bybit":
            return tuple(normalize_bybit(raw))
        if exchange == "okx":
            return tuple(normalize_okx(raw))
        raise ValueError(f"unsupported private-event exchange: {exchange}")

    async def handle(self, event: Mapping[str, object]) -> None:
        if event.get("type") == "stream_incident":
            await self._record_incident("PRIVATE_STREAM", str(event.get("detail", "private stream incident")), critical=True)
            return
        normalized_events = self._normalize(event)
        if not normalized_events:
            return
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for normalized in normalized_events:
                    await self._persist_event(conn, normalized)

    async def _persist_event(self, conn: asyncpg.Connection, event: PrivateEvent | FillEvent | PositionEvent) -> None:
        now = datetime.now(timezone.utc)
        kind = "FILL" if isinstance(event, FillEvent) else "POSITION" if isinstance(event, PositionEvent) else event.kind
        symbol = event.symbol
        event_ts = event.event_ts or now
        await conn.execute(
            """insert into veto.private_execution_events(session_id,exchange,event_type,symbol,event_ts,payload)
               values($1::uuid,$2,$3,$4,$5,$6::jsonb)""",
            self.session_id, self.exchange, kind, symbol, event_ts, json.dumps(asdict(event), default=str),
        )
        await conn.execute(
            """insert into veto.private_stream_state(session_id,exchange,connected,authenticated,last_event_at,status,updated_at)
               values($1::uuid,$2,true,true,$3,'LIVE',now())
               on conflict(session_id,exchange) do update
               set connected=true,authenticated=true,last_event_at=excluded.last_event_at,status='LIVE',detail=null,updated_at=now()""",
            self.session_id, self.exchange, event_ts,
        )
        if isinstance(event, FillEvent):
            await self._persist_fill(conn, event)
        elif isinstance(event, PositionEvent):
            await self._persist_position(conn, event)
        elif event.kind == "ORDER":
            await self._persist_order(conn, event)
        elif event.kind == "ACCOUNT":
            await self._persist_account(conn, event)

    async def _persist_fill(self, conn: asyncpg.Connection, event: FillEvent) -> None:
        execution_order_id = None
        if event.client_order_id:
            execution_order_id = await conn.fetchval(
                "select execution_order_id from veto.execution_orders where client_order_id=$1",
                event.client_order_id,
            )
        if execution_order_id:
            await conn.execute(
                """insert into veto.execution_fills(fill_id,execution_order_id,exchange,symbol,side,price,qty,fee,fee_asset,liquidity_role,exchange_ts,raw)
                   values($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb) on conflict(fill_id) do nothing""",
                event.fill_id, execution_order_id, self.exchange, event.symbol, event.side, event.price, event.qty,
                event.fee, event.fee_asset, event.liquidity_role, event.event_ts, json.dumps(event.raw, default=str),
            )
        realized = event.realized_pnl or Decimal("0")
        fee = abs(event.fee or Decimal("0"))
        if realized != 0 or fee != 0:
            await conn.execute(
                """insert into veto.position_ledgers(session_id,exchange,symbol,event_ts,realized_pnl_usd,fee_usd,funding_usd,net_realized_pnl_usd,raw)
                   values($1::uuid,$2,$3,$4,$5,$6,0,$7,$8::jsonb)""",
                self.session_id, self.exchange, event.symbol, event.event_ts, realized, fee,
                realized - fee, json.dumps(event.raw, default=str),
            )

    async def _persist_position(self, conn: asyncpg.Connection, event: PositionEvent) -> None:
        await conn.execute(
            """insert into veto.execution_position_snapshots(session_id,exchange,symbol,side,qty,entry_price,mark_price,liquidation_price,unrealized_pnl_usd,leverage,observed_at,raw)
               values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)""",
            self.session_id, self.exchange, event.symbol, event.side, event.qty, event.entry_price, event.mark_price,
            event.liquidation_price, event.unrealized_pnl, event.leverage, event.event_ts, json.dumps(event.raw, default=str),
        )

    async def _persist_order(self, conn: asyncpg.Connection, event: PrivateEvent) -> None:
        raw = event.payload
        client_id = None
        exchange_id = None
        status = None
        if self.exchange == "binance":
            client_id = raw.get("c"); exchange_id = raw.get("i"); status = raw.get("X")
            status = {"NEW":"ACCEPTED","PARTIALLY_FILLED":"PARTIALLY_FILLED","FILLED":"FILLED","CANCELED":"CANCELLED","REJECTED":"REJECTED","EXPIRED":"CANCELLED"}.get(str(status), None)
        elif self.exchange == "bybit":
            rows = raw.get("data") or []
            row = rows[0] if isinstance(rows, list) and rows else raw
            client_id = row.get("orderLinkId"); exchange_id = row.get("orderId")
            status = {"New":"ACCEPTED","PartiallyFilled":"PARTIALLY_FILLED","Filled":"FILLED","Cancelled":"CANCELLED","Rejected":"REJECTED","Deactivated":"CANCELLED"}.get(str(row.get("orderStatus")), None)
        elif self.exchange == "okx":
            client_id = raw.get("clOrdId"); exchange_id = raw.get("ordId")
            status = {"live":"ACCEPTED","partially_filled":"PARTIALLY_FILLED","filled":"FILLED","canceled":"CANCELLED"}.get(str(raw.get("state")), None)
        if not client_id:
            return
        await conn.execute(
            """update veto.execution_orders set status=coalesce($2,status),exchange_order_id=coalesce($3::text,exchange_order_id),
               last_exchange_payload=$4::jsonb,updated_at=now(),terminal_at=case when $2 in ('FILLED','CANCELLED','REJECTED') then coalesce(terminal_at,now()) else terminal_at end
               where client_order_id=$1""",
            str(client_id), status, str(exchange_id) if exchange_id is not None else None, json.dumps(raw, default=str),
        )

    async def _persist_account(self, conn: asyncpg.Connection, event: PrivateEvent) -> None:
        raw = event.payload
        equity = available = margin = None
        if self.exchange == "binance":
            balances = raw.get("B") or []
            usdt = next((r for r in balances if str(r.get("a")) == "USDT"), None)
            if usdt:
                equity = usdt.get("wb"); available = usdt.get("cw"); margin = usdt.get("wb")
        elif self.exchange == "bybit":
            rows = raw.get("data") or []
            row = rows[0] if isinstance(rows, list) and rows else None
            if row:
                equity = row.get("totalEquity"); available = row.get("totalAvailableBalance"); margin = row.get("totalMarginBalance")
        elif self.exchange == "okx":
            rows = raw.get("data") or []
            row = rows[0] if isinstance(rows, list) and rows else None
            if row:
                equity = row.get("totalEq"); available = row.get("availEq"); margin = row.get("adjEq") or row.get("totalEq")
        if equity in (None, ""):
            return
        await conn.execute(
            """insert into veto.execution_account_snapshots(session_id,exchange,equity_usd,available_balance_usd,margin_balance_usd,observed_at,raw)
               values($1::uuid,$2,$3,$4,$5,$6,$7::jsonb)""",
            self.session_id, self.exchange, Decimal(str(equity)),
            Decimal(str(available)) if available not in (None, "") else None,
            Decimal(str(margin)) if margin not in (None, "") else None,
            event.event_ts, json.dumps(raw, default=str),
        )

    async def _record_incident(self, incident_type: str, detail: str, *, critical: bool) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                "insert into veto.execution_incidents(session_id,severity,incident_type,exchange,detail) values($1::uuid,$2,$3,$4,$5)",
                self.session_id, "CRITICAL" if critical else "WARN", incident_type, self.exchange, detail,
            )
            await conn.execute(
                """insert into veto.private_stream_state(session_id,exchange,connected,authenticated,last_event_at,status,detail,updated_at)
                   values($1::uuid,$2,false,false,null,'STALE',$3,now())
                   on conflict(session_id,exchange) do update set connected=false,authenticated=false,status='STALE',detail=excluded.detail,updated_at=now()""",
                self.session_id, self.exchange, detail,
            )
