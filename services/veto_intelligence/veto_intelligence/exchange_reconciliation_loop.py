from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Mapping

import asyncpg

from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter


@dataclass(frozen=True)
class ReconciliationSnapshot:
    local_open_orders: int
    exchange_open_orders: int
    local_positions: int
    exchange_positions: int
    mismatch: bool
    detail: Mapping[str, Any]


class ExchangeReconciliationLoop:
    """Continuously compare durable local execution truth with the venue.

    New risk must remain fail-closed whenever exchange truth cannot be fetched or any mismatch exists.
    """

    def __init__(self, pool: asyncpg.Pool, *, session_id: str, exchange: str, adapter: object, interval_seconds: float = 5.0):
        self.pool = pool
        self.session_id = session_id
        self.exchange = exchange
        self.adapter = adapter
        self.interval_seconds = interval_seconds

    async def run(self) -> None:
        while True:
            try:
                snapshot = await self.reconcile_once()
                await self.persist(snapshot)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                await self.persist(ReconciliationSnapshot(0,0,0,0,True,{"error":str(exc),"fetch_failed":True}))
            await asyncio.sleep(self.interval_seconds)

    async def reconcile_once(self) -> ReconciliationSnapshot:
        async with self.pool.acquire() as conn:
            local_orders = await conn.fetch(
                "select symbol,client_order_id,status from veto.execution_orders where session_id=$1::uuid and status in ('PENDING_SUBMIT','ACCEPTED','PARTIALLY_FILLED','UNKNOWN')",
                self.session_id,
            )
            local_positions = await conn.fetch(
                """select distinct on(exchange,symbol) symbol,side,qty from veto.execution_position_snapshots
                   where session_id=$1::uuid and exchange=$2 order by exchange,symbol,observed_at desc""",
                self.session_id,self.exchange,
            )
        exchange_orders = await self._fetch_open_orders(local_orders)
        exchange_positions = await self._fetch_positions()
        local_open = [r for r in local_orders]
        local_pos = [r for r in local_positions if Decimal(str(r['qty'] or 0)) != 0]
        detail = {
            "local_order_ids": sorted(str(r['client_order_id']) for r in local_open),
            "exchange_order_ids": sorted(str(x.get('client_order_id') or x.get('order_id') or '') for x in exchange_orders),
            "local_positions": [{"symbol":str(r['symbol']),"qty":str(r['qty'])} for r in local_pos],
            "exchange_positions": [{"symbol":str(x.get('symbol')),"qty":str(x.get('qty'))} for x in exchange_positions if Decimal(str(x.get('qty') or 0)) != 0],
        }
        mismatch = len(local_open) != len(exchange_orders) or len(local_pos) != len([x for x in exchange_positions if Decimal(str(x.get('qty') or 0)) != 0])
        return ReconciliationSnapshot(len(local_open),len(exchange_orders),len(local_pos),len([x for x in exchange_positions if Decimal(str(x.get('qty') or 0)) != 0]),mismatch,detail)

    async def persist(self, snapshot: ReconciliationSnapshot) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.execution_reconciliation(
                     session_id,exchange,local_open_orders,exchange_open_orders,local_positions,exchange_positions,mismatch,mismatch_detail,checked_at)
                   values($1::uuid,$2,$3,$4,$5,$6,$7,$8::jsonb,now())""",
                self.session_id,self.exchange,snapshot.local_open_orders,snapshot.exchange_open_orders,
                snapshot.local_positions,snapshot.exchange_positions,snapshot.mismatch,json.dumps(dict(snapshot.detail),default=str),
            )

    async def _fetch_open_orders(self, local_orders) -> list[dict[str, Any]]:
        out=[]
        for row in local_orders:
            try:
                raw=await self.adapter.get_order(str(row['symbol']),str(row['client_order_id']))
            except Exception:
                continue
            out.append({"client_order_id":str(row['client_order_id']),"raw":raw})
        return out

    async def _fetch_positions(self) -> list[dict[str, Any]]:
        if isinstance(self.adapter, BinanceUsdMAdapter):
            raw=await self.adapter._request("GET","/fapi/v2/positionRisk",{})
            rows=raw if isinstance(raw,list) else []
            return [{"symbol":r.get("symbol"),"qty":r.get("positionAmt",0)} for r in rows]
        if isinstance(self.adapter, BybitLinearAdapter):
            raw=await self.adapter._get("/v5/position/list",{"category":"linear","settleCoin":"USDT"})
            rows=((raw.get("result") or {}).get("list") or [])
            return [{"symbol":r.get("symbol"),"qty":r.get("size",0)} for r in rows]
        if isinstance(self.adapter, OkxSwapAdapter):
            raw=await self.adapter._get("/api/v5/account/positions",{"instType":"SWAP"})
            return [{"symbol":r.get("instId"),"qty":r.get("pos",0)} for r in (raw.get("data") or [])]
        raise TypeError(type(self.adapter).__name__)
