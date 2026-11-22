"""Public exchange diagnostics for the existing Render worker."""
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
import json
import os

import httpx

PROBES = (
    ("binance", "spot", "https://api.binance.com/api/v3/time", None),
    ("binance", "futures", "https://fapi.binance.com/fapi/v1/time", None),
    ("bybit", "spot", "https://api.bybit.com/v5/market/instruments-info?category=spot&symbol=BTCUSDT", None),
    ("bybit", "futures", "https://api.bybit.com/v5/market/instruments-info?category=linear&symbol=BTCUSDT", None),
    ("okx", "spot", "https://www.okx.com/api/v5/public/instruments?instType=SPOT&instId=BTC-USDT", None),
    ("okx", "futures", "https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=BTC-USDT-SWAP", None),
    ("hyperliquid", "spot", "https://api.hyperliquid.xyz/info", {"type": "spotMeta"}),
    ("hyperliquid", "futures", "https://api.hyperliquid.xyz/info", {"type": "meta"}),
)


def check(client, probe):
    venue, market, url, body = probe
    result = {"venue": venue, "market": market}
    try:
        response = client.get(url) if body is None else client.post(url, json=body)
        result["httpStatus"] = response.status_code
        if response.status_code != 200:
            return result | {"status": {403: "FORBIDDEN", 451: "REGION_RESTRICTED", 429: "RATE_LIMITED"}
                             .get(response.status_code, "HTTP_ERROR")}
        payload = response.json()
        verified = isinstance(payload, dict) and (
            (venue == "binance" and type(payload.get("serverTime")) is int)
            or (venue == "bybit" and payload.get("retCode") == 0 and isinstance(payload.get("result"), dict))
            or (venue == "okx" and payload.get("code") == "0" and bool(payload.get("data")))
            or (venue == "hyperliquid" and isinstance(payload.get("universe"), list))
        )
        return result | {"status": "PUBLIC_RESPONSE_VERIFIED" if verified else "RESPONSE_UNVERIFIED"}
    except (httpx.HTTPError, ValueError):
        return result | {"status": "TRANSPORT_OR_PAYLOAD_ERROR"}


def report():
    with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client, ThreadPoolExecutor(4) as pool:
        results = list(pool.map(lambda probe: check(client, probe), PROBES))
    return {"checkedAt": datetime.now(UTC).isoformat(),
            "renderService": os.getenv("RENDER_SERVICE_ID"), "results": results}


def main():
    print(json.dumps(report()), flush=True)
