from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Mapping

import asyncpg

from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter

EPS = Decimal("0.00000001")
OPEN_LOCAL = ("PENDING_SUBMIT", "ACCEPTED", "PARTIALLY_FILLED", "UNKNOWN")


@dataclass(frozen=True)
class ReconciliationSnapshot:
    local_open_orders: int
    exchange_open_orders: int
    local_positions: int
    exchange_positions: int
    mismatch: bool
    detail: Mapping[str, Any]


class ExchangeReconciliationLoop:
    """Compare durable VETO truth with venue truth by identity, symbol, side and quantity."""

    def __init__(self, pool: asyncpg.Pool, *, session_id: str, exchange: str, adapter: object, interval_seconds: float = 5.0):
        self.pool=pool; self.session_id=session_id; self.exchange=exchange; self.adapter=adapter; self.interval_seconds=interval_seconds

    async def run(self) -> None:
        while True:
            try:
                snapshot=await self.reconcile_once(); await self.persist(snapshot)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                await self.persist(ReconciliationSnapshot(0,0,0,0,True,{"error":str(exc),"fetch_failed":True}))
            await asyncio.sleep(self.interval_seconds)

    async def reconcile_once(self) -> ReconciliationSnapshot:
        local_orders, local_positions = await self._local_truth()
        venue_orders = await self._fetch_all_open_orders()
        venue_positions = await self._fetch_positions()

        local_order_map={str(r["client_order_id"]): r for r in local_orders}
        venue_order_map={str(r.get("client_order_id") or ""): r for r in venue_orders if r.get("client_order_id")}
        missing_on_venue=sorted(cid for cid in local_order_map if cid not in venue_order_map)
        orphan_veto=sorted(cid for cid in venue_order_map if cid.startswith("veto-") and cid not in local_order_map)

        order_detail=[]
        for cid in sorted(set(local_order_map) & set(venue_order_map)):
            local=local_order_map[cid]; venue=venue_order_map[cid]
            local_qty=Decimal(str(local["requested_qty"] or 0)); venue_qty=Decimal(str(venue.get("qty") or 0))
            local_side=str(local["side"]); venue_side=str(venue.get("side") or "")
            local_symbol=str(local["symbol"]); venue_symbol=str(venue.get("symbol") or "")
            same=local_symbol==venue_symbol and local_side==venue_side and abs(local_qty-venue_qty)<=EPS
            if not same:
                order_detail.append({"client_order_id":cid,"local":{"symbol":local_symbol,"side":local_side,"qty":str(local_qty)},"venue":{"symbol":venue_symbol,"side":venue_side,"qty":str(venue_qty)}})

        local_pos_map={str(r["symbol"]): {"side":str(r["side"]),"qty":abs(Decimal(str(r["qty"] or 0)))} for r in local_positions if abs(Decimal(str(r["qty"] or 0)))>EPS}
        venue_pos_map={str(r.get("symbol")): {"side":str(r.get("side")),"qty":abs(Decimal(str(r.get("qty") or 0)))} for r in venue_positions if abs(Decimal(str(r.get("qty") or 0)))>EPS}
        position_detail=[]
        for symbol in sorted(set(local_pos_map)|set(venue_pos_map)):
            local=local_pos_map.get(symbol); venue=venue_pos_map.get(symbol)
            if local is None or venue is None or local["side"]!=venue["side"] or abs(local["qty"]-venue["qty"])>EPS:
                position_detail.append({"symbol":symbol,"local":local,"venue":venue})

        cancelled_orphans=[]
        cancel_failures=[]
        for cid in orphan_veto:
            row=venue_order_map[cid]
            try:
                await self.adapter.cancel_order(str(row["symbol"]),cid)
                cancelled_orphans.append(cid)
            except Exception as exc:
                cancel_failures.append({"client_order_id":cid,"error":str(exc)})

        mismatch=bool(missing_on_venue or orphan_veto or order_detail or position_detail or cancel_failures)
        detail={
            "missing_local_orders_on_venue":missing_on_venue,
            "orphan_veto_orders":orphan_veto,
            "cancelled_orphans":cancelled_orphans,
            "orphan_cancel_failures":cancel_failures,
            "order_identity_mismatches":order_detail,
            "position_mismatches":position_detail,
            "local_order_ids":sorted(local_order_map),
            "venue_order_ids":sorted(venue_order_map),
            "local_positions":{k:{"side":v["side"],"qty":str(v["qty"])} for k,v in local_pos_map.items()},
            "venue_positions":{k:{"side":v["side"],"qty":str(v["qty"])} for k,v in venue_pos_map.items()},
        }
        return ReconciliationSnapshot(len(local_order_map),len(venue_order_map),len(local_pos_map),len(venue_pos_map),mismatch,detail)

    async def _local_truth(self):
        async with self.pool.acquire() as conn:
            orders=await conn.fetch(
                """select symbol,client_order_id,status,side,requested_qty from veto.execution_orders
                   where session_id=$1::uuid and exchange=$2 and status=any($3::text[])""",
                self.session_id,self.exchange,list(OPEN_LOCAL),
            )
            positions=await conn.fetch(
                """select distinct on(exchange,symbol) symbol,side,qty from veto.execution_position_snapshots
                   where session_id=$1::uuid and exchange=$2 order by exchange,symbol,observed_at desc""",
                self.session_id,self.exchange,
            )
        return orders,positions

    async def persist(self,snapshot:ReconciliationSnapshot)->None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.execution_reconciliation(session_id,exchange,local_open_orders,exchange_open_orders,local_positions,exchange_positions,mismatch,mismatch_detail,checked_at)
                   values($1::uuid,$2,$3,$4,$5,$6,$7,$8::jsonb,now())""",
                self.session_id,self.exchange,snapshot.local_open_orders,snapshot.exchange_open_orders,snapshot.local_positions,snapshot.exchange_positions,snapshot.mismatch,json.dumps(dict(snapshot.detail),default=str),
            )

    async def _fetch_all_open_orders(self)->list[dict[str,Any]]:
        if isinstance(self.adapter,BinanceUsdMAdapter):
            raw=await self.adapter._request("GET","/fapi/v1/openOrders",{})
            return [{"client_order_id":r.get("clientOrderId"),"order_id":r.get("orderId"),"symbol":r.get("symbol"),"side":r.get("side"),"qty":r.get("origQty",0)} for r in (raw if isinstance(raw,list) else [])]
        if isinstance(self.adapter,BybitLinearAdapter):
            raw=await self.adapter._get("/v5/order/realtime",{"category":"linear","settleCoin":"USDT","openOnly":0,"limit":50})
            rows=((raw.get("result") or {}).get("list") or [])
            return [{"client_order_id":r.get("orderLinkId"),"order_id":r.get("orderId"),"symbol":r.get("symbol"),"side":"BUY" if r.get("side")=="Buy" else "SELL","qty":r.get("qty",0)} for r in rows if r.get("orderStatus") in {"New","PartiallyFilled","Untriggered"}]
        if isinstance(self.adapter,OkxSwapAdapter):
            raw=await self.adapter._get("/api/v5/trade/orders-pending",{"instType":"SWAP"})
            return [{"client_order_id":r.get("clOrdId"),"order_id":r.get("ordId"),"symbol":r.get("instId"),"side":"BUY" if r.get("side")=="buy" else "SELL","qty":r.get("sz",0)} for r in (raw.get("data") or [])]
        raise TypeError(type(self.adapter).__name__)

    async def _fetch_positions(self)->list[dict[str,Any]]:
        if isinstance(self.adapter,BinanceUsdMAdapter):
            raw=await self.adapter._request("GET","/fapi/v2/positionRisk",{})
            rows=raw if isinstance(raw,list) else []
            out=[]
            for r in rows:
                qty=Decimal(str(r.get("positionAmt") or 0))
                out.append({"symbol":r.get("symbol"),"qty":abs(qty),"side":"FLAT" if qty==0 else ("LONG" if qty>0 else "SHORT")})
            return out
        if isinstance(self.adapter,BybitLinearAdapter):
            raw=await self.adapter._get("/v5/position/list",{"category":"linear","settleCoin":"USDT"})
            rows=((raw.get("result") or {}).get("list") or [])
            return [{"symbol":r.get("symbol"),"qty":r.get("size",0),"side":"FLAT" if Decimal(str(r.get("size") or 0))==0 else ("LONG" if r.get("side")=="Buy" else "SHORT")} for r in rows]
        if isinstance(self.adapter,OkxSwapAdapter):
            raw=await self.adapter._get("/api/v5/account/positions",{"instType":"SWAP"})
            out=[]
            for r in (raw.get("data") or []):
                qty=Decimal(str(r.get("pos") or 0)); pos_side=str(r.get("posSide") or "net")
                side="FLAT" if qty==0 else ("LONG" if pos_side=="long" or (pos_side=="net" and qty>0) else "SHORT")
                out.append({"symbol":r.get("instId"),"qty":abs(qty),"side":side})
            return out
        raise TypeError(type(self.adapter).__name__)
