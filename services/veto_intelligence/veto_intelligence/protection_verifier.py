from __future__ import annotations

import asyncio
from decimal import Decimal

import asyncpg

from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter


class ProtectionVerifierLoop:
    """Verify exchange-side protective orders and keep durable coverage truth fresh."""

    def __init__(self, pool: asyncpg.Pool, *, session_id: str, exchange: str, adapter: object, interval_seconds: float = 3.0):
        self.pool=pool; self.session_id=session_id; self.exchange=exchange; self.adapter=adapter; self.interval_seconds=interval_seconds

    async def run(self) -> None:
        while True:
            try:
                await self.verify_once()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                await self._incident(f"protection verification failed: {exc}")
            await asyncio.sleep(self.interval_seconds)

    async def verify_once(self) -> None:
        async with self.pool.acquire() as conn:
            rows=await conn.fetch(
                """select exchange,symbol,position_side,position_qty,stop_order_id,take_profit_order_id,stop_price,take_profit_price
                   from veto.protective_order_state where session_id=$1::uuid and exchange=$2 and position_qty>0""",
                self.session_id,self.exchange,
            )
        for row in rows:
            stop_active,tp_active=await self._verify_row(row)
            async with self.pool.acquire() as conn:
                await conn.execute(
                    """update veto.protective_order_state set stop_verified=$4,take_profit_verified=$5,
                       covered_qty=case when $4 then position_qty else 0 end,
                       incident_open=not $4,last_verified_at=now(),updated_at=now()
                       where session_id=$1::uuid and exchange=$2 and symbol=$3""",
                    self.session_id,self.exchange,str(row['symbol']),stop_active,tp_active,
                )

    async def _verify_row(self,row) -> tuple[bool,bool]:
        symbol=str(row['symbol'])
        stop_id=row['stop_order_id']; tp_id=row['take_profit_order_id']
        if isinstance(self.adapter,BinanceUsdMAdapter):
            stop=await self._binance_order(symbol,stop_id) if stop_id else None
            tp=await self._binance_order(symbol,tp_id) if tp_id else None
            return self._active_status(stop), self._active_status(tp) if tp_id else False
        if isinstance(self.adapter,BybitLinearAdapter):
            raw=await self.adapter._get('/v5/position/list',{'category':'linear','symbol':symbol})
            rows=((raw.get('result') or {}).get('list') or [])
            if not rows: return False,False
            pos=rows[0]
            return bool(pos.get('stopLoss')), bool(pos.get('takeProfit'))
        if isinstance(self.adapter,OkxSwapAdapter):
            raw=await self.adapter._get('/api/v5/trade/orders-algo-pending',{'ordType':'conditional','instId':symbol})
            rows=raw.get('data') or []
            stop_active=any((not stop_id or str(r.get('algoId'))==str(stop_id)) and r.get('slTriggerPx') not in (None,'') for r in rows)
            tp_active=any((not tp_id or str(r.get('algoId'))==str(tp_id)) and r.get('tpTriggerPx') not in (None,'') for r in rows) if tp_id else False
            return stop_active,tp_active
        raise TypeError(type(self.adapter).__name__)

    async def cleanup_stale(self) -> int:
        async with self.pool.acquire() as conn:
            rows=await conn.fetch(
                """select symbol,position_side,stop_order_id,take_profit_order_id from veto.protective_order_state
                   where session_id=$1::uuid and exchange=$2 and position_qty=0 and (stop_order_id is not null or take_profit_order_id is not null)""",
                self.session_id,self.exchange,
            )
        cleaned=0
        for row in rows:
            symbol=str(row['symbol'])
            for oid in (row['stop_order_id'],row['take_profit_order_id']):
                if not oid: continue
                try:
                    if isinstance(self.adapter,BinanceUsdMAdapter):
                        await self.adapter._request('DELETE','/fapi/v1/order',{'symbol':symbol,'orderId':oid})
                    elif isinstance(self.adapter,OkxSwapAdapter):
                        await self.adapter._post('/api/v5/trade/cancel-algos',[{'instId':symbol,'algoId':str(oid)}])
                except Exception:
                    pass
            async with self.pool.acquire() as conn:
                await conn.execute(
                    """update veto.protective_order_state set stop_order_id=null,take_profit_order_id=null,
                       stop_verified=false,take_profit_verified=false,covered_qty=0,incident_open=false,updated_at=now()
                       where session_id=$1::uuid and exchange=$2 and symbol=$3""",
                    self.session_id,self.exchange,symbol,
                )
            cleaned+=1
        return cleaned

    async def _binance_order(self,symbol:str,order_id) -> dict | None:
        try: return await self.adapter._request('GET','/fapi/v1/order',{'symbol':symbol,'orderId':order_id})
        except Exception: return None

    @staticmethod
    def _active_status(raw:dict | None) -> bool:
        return bool(raw and str(raw.get('status','')).upper() in {'NEW','PARTIALLY_FILLED'})

    async def _incident(self,detail:str) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                "insert into veto.execution_incidents(session_id,severity,incident_type,exchange,detail) values($1::uuid,'CRITICAL','PROTECTION_VERIFY',$2,$3)",
                self.session_id,self.exchange,detail,
            )
