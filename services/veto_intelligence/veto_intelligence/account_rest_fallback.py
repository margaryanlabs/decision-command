from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

import asyncpg

from .execution import BinanceUsdMAdapter, BybitLinearAdapter, OkxSwapAdapter


class AccountRestFallback:
    """Poll account equity/margin via REST so loss governors survive private-WS gaps."""

    def __init__(self,pool:asyncpg.Pool,*,session_id:str,exchange:str,adapter:object,interval_seconds:float=10.0):
        self.pool=pool; self.session_id=session_id; self.exchange=exchange; self.adapter=adapter; self.interval_seconds=interval_seconds

    async def run(self)->None:
        while True:
            try:
                snapshot=await self.fetch_once(); await self.persist(snapshot)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                async with self.pool.acquire() as conn:
                    await conn.execute(
                        "insert into veto.execution_incidents(session_id,severity,incident_type,exchange,detail) values($1::uuid,'WARN','ACCOUNT_REST_FALLBACK',$2,$3)",
                        self.session_id,self.exchange,str(exc),
                    )
            await asyncio.sleep(self.interval_seconds)

    async def fetch_once(self)->dict[str,Any]:
        if isinstance(self.adapter,BinanceUsdMAdapter):
            raw=await self.adapter._request("GET","/fapi/v2/account",{})
            return {"equity":raw.get("totalWalletBalance"),"available":raw.get("availableBalance"),"margin":raw.get("totalMarginBalance"),"raw":raw}
        if isinstance(self.adapter,BybitLinearAdapter):
            raw=await self.adapter._get("/v5/account/wallet-balance",{"accountType":"UNIFIED"})
            rows=((raw.get("result") or {}).get("list") or []); row=rows[0] if rows else {}
            return {"equity":row.get("totalEquity"),"available":row.get("totalAvailableBalance"),"margin":row.get("totalMarginBalance"),"raw":raw}
        if isinstance(self.adapter,OkxSwapAdapter):
            raw=await self.adapter._get("/api/v5/account/balance",{})
            rows=raw.get("data") or []; row=rows[0] if rows else {}
            return {"equity":row.get("totalEq"),"available":row.get("availEq"),"margin":row.get("adjEq") or row.get("totalEq"),"raw":raw}
        raise TypeError(type(self.adapter).__name__)

    async def persist(self,snapshot:dict[str,Any])->None:
        equity=snapshot.get("equity")
        if equity in (None,""):
            raise RuntimeError("venue account response missing equity")
        available=snapshot.get("available"); margin=snapshot.get("margin")
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.execution_account_snapshots(session_id,exchange,equity_usd,available_balance_usd,margin_balance_usd,observed_at,raw)
                   values($1::uuid,$2,$3,$4,$5,$6,$7::jsonb)""",
                self.session_id,self.exchange,Decimal(str(equity)),
                Decimal(str(available)) if available not in (None,"") else None,
                Decimal(str(margin)) if margin not in (None,"") else None,
                datetime.now(timezone.utc),json.dumps(snapshot.get("raw") or {},default=str),
            )
