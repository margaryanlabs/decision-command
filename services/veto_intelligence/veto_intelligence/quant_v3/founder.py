"""Private, GET-only account sidecar. Keep credentials out of the public Worker."""
import asyncio
import hashlib
import hmac
import os
import re
import time
from decimal import Decimal
from urllib.parse import urlencode

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
SPOT = "https://api.binance.com"
USD_M = "https://fapi.binance.com"
ENDPOINTS = {
    "permissions": (SPOT, "/sapi/v1/account/apiRestrictions"),
    "spot": (SPOT, "/api/v3/account"),
    "fills": (SPOT, "/api/v3/myTrades"),
    "margin": (USD_M, "/fapi/v3/account"),
    "positions": (USD_M, "/fapi/v3/positionRisk"),
    "income": (USD_M, "/fapi/v1/income"),
    "futures_fills": (USD_M, "/fapi/v1/userTrades"),
}


def readonly(permissions):
    if not isinstance(permissions, dict):
        return False
    required = {"enableReading", "ipRestrict"}
    forbidden = {"enableWithdrawals", "enableInternalTransfer", "enableMargin", "enableFutures",
                 "permitsUniversalTransfer", "enableVanillaOptions", "enableSpotAndMarginTrading"}
    return (
        all(permissions.get(key) is True for key in required)
        and all(permissions.get(key) is False for key in forbidden)
        and all(value is False for key, value in permissions.items()
                if key not in required | {"createTime", "enableFixReadOnly", "tradingAuthorityExpirationTime"})
    )


def select(row, fields):
    return {key: row.get(key) for key in fields.split()}


def risk_summary(positions, equity):
    if positions is None:
        return {"gross": None, "leverage": None, "largestShare": None}
    sizes = [abs(Decimal(row["notional"])) for row in positions]
    gross = sum(sizes, Decimal(0))
    return {
        "gross": str(gross),
        "leverage": str(gross / equity) if equity is not None and equity > 0 else None,
        "largestShare": str(max(sizes) / gross) if gross else None,
    }


async def snapshot(client, key, secret, symbols):
    async def get(name, **params):
        origin, path = ENDPOINTS[name]
        query = urlencode(dict(**params, recvWindow=5000, timestamp=time.time_ns() // 1_000_000))
        signature = hmac.new(secret.encode(), query.encode(), hashlib.sha256).hexdigest()
        r = await client.get(f"{origin}{path}?{query}&signature={signature}",
                             headers={"X-MBX-APIKEY": key}, follow_redirects=False)
        if r.status_code != 200:
            raise ValueError("source unavailable")
        return r.json()

    if not readonly(await get("permissions")):
        raise ValueError("read-only, IP restricted key required")
    started = time.time_ns() // 1_000_000
    spot = await get("spot", omitZeroBalances="true")
    balances = [select(x, "asset free locked") for x in spot["balances"]]
    partial = []

    async def optional(name, **params):
        try:
            return await get(name, **params)
        except (httpx.HTTPError, ValueError):
            partial.append(name + (":" + params["symbol"] if "symbol" in params else ""))
            return None

    account, raw, records = await asyncio.gather(optional("margin"), optional("positions"),
                                                  optional("income", limit=1000))
    equity = Decimal(account["totalMarginBalance"]) if account else None
    positions = [] if raw is not None else None
    for row in raw or []:
        amount = Decimal(row["positionAmt"])
        if not amount:
            continue
        pos = select(row, "symbol positionSide positionAmt entryPrice markPrice notional "
                          "unRealizedProfit liquidationPrice updateTime")
        mark, liquidation = Decimal(row["markPrice"]), Decimal(row["liquidationPrice"])
        pos["liquidationDistancePct"] = (
            str(100 * (mark - liquidation) / mark * (1 if amount > 0 else -1))
            if liquidation > 0 and mark > 0 else None
        )
        positions.append(pos)
    totals, income, trades = {}, [], []
    for row in records or []:
        if row["incomeType"] not in ("REALIZED_PNL", "FUNDING_FEE", "COMMISSION"):
            continue
        income.append(select(row, "symbol time incomeType asset income"))
        k = row["asset"], row["incomeType"]
        totals[k] = totals.get(k, Decimal(0)) + Decimal(row["income"])
    # Binance spot fills are scoped by symbol. Never infer quote assets from balances.
    for market, symbol in symbols:
        fills = await optional("fills" if market == "SPOT" else "futures_fills",
                               symbol=symbol, limit=100)
        for row in fills or []:
            trades.append({"market": market, "side": row.get("side") or ("BUY" if row["isBuyer"] else "SELL"),
                           **select(row, "time symbol price qty commission commissionAsset realizedPnl")})
    return {"observedAt": started, "execution_authorized": False, "balances": balances,
            "positions": positions, "equity": str(equity) if equity is not None else None,
            "unrealized": account.get("totalUnrealizedProfit") if account else None,
            "totals": [{"asset": k[0], "incomeType": k[1], "amount": str(v)} for k, v in totals.items()],
            "income": income, "trades": trades, "partial": partial, "symbols": symbols,
            **risk_summary(positions, equity)}


_lock = asyncio.Lock()
_last = 0.0


@app.get("/founder/binance")
async def read_account(request: Request):
    global _last
    token = os.getenv("VETO_ACCOUNT_TOKEN", "")
    api_key, secret = os.getenv("BINANCE_READ_KEY"), os.getenv("BINANCE_READ_SECRET")
    headers = {"Cache-Control": "private, no-store"}
    if (len(token) < 32 or not api_key or not secret or request.query_params
            or not hmac.compare_digest(request.headers.get("authorization", "").encode(),
                                       ("Bearer " + token).encode())):
        return JSONResponse(None, status_code=403, headers=headers)
    symbols = [x.split(":") for x in os.getenv("BINANCE_HISTORY_SYMBOLS", "").split(",") if x]
    if len(symbols) > 8 or any(len(x) != 2 or x[0] not in ("SPOT", "USDM")
                                or not re.fullmatch("[A-Z0-9]{3,24}", x[1]) for x in symbols):
        return JSONResponse(None, status_code=503, headers=headers)
    async with _lock:
        if time.monotonic() - _last < 3:
            return JSONResponse(None, status_code=429, headers=headers)
        _last = time.monotonic()
    try:
        async with asyncio.timeout(10), httpx.AsyncClient(timeout=4, trust_env=False) as client:
            return JSONResponse(await snapshot(client, api_key, secret, symbols), headers=headers)
    except Exception:
        # Do not log signed URLs, response bodies or account identifiers.
        return JSONResponse(None, status_code=503, headers=headers)

