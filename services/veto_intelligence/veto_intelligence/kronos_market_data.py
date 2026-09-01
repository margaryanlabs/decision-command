from __future__ import annotations

from dataclasses import asdict, dataclass
from time import time
from typing import Any, Sequence

import httpx

BYBIT_KLINE_URL = "https://api.bybit.com/v5/market/kline"
KRONOS_MARKET_DATA_VERSION = "bybit-linear-closed-klines-v1"


@dataclass(frozen=True, slots=True)
class ClosedKline:
    timestamp_ms: int
    open: float
    high: float
    low: float
    close: float
    volume: float
    amount: float


def canonical_base_symbol(symbol: str) -> str:
    value = symbol.strip().upper()
    if not value:
        raise ValueError("symbol is required")
    value = value.split(":", 1)[0]
    value = value.replace("-", "").replace("/", "")
    if value.endswith("USDT"):
        value = value[:-4]
    if not value or not value.isalnum():
        raise ValueError("unsupported symbol")
    return value


def bybit_linear_symbol(symbol: str) -> str:
    return f"{canonical_base_symbol(symbol)}USDT"


def veto_instrument_id(symbol: str) -> str:
    return f"{canonical_base_symbol(symbol)}-USDT:perpetual"


def closed_klines_from_bybit_rows(
    rows: Sequence[Sequence[Any]],
    *,
    interval_seconds: int,
    now_ms: int | None = None,
) -> tuple[ClosedKline, ...]:
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    current_ms = int(time() * 1000) if now_ms is None else int(now_ms)
    interval_ms = interval_seconds * 1000
    parsed: list[ClosedKline] = []
    for raw in rows:
        if len(raw) < 7:
            continue
        try:
            start_ms = int(raw[0])
            open_price = float(raw[1])
            high = float(raw[2])
            low = float(raw[3])
            close = float(raw[4])
            volume = float(raw[5])
            turnover = float(raw[6])
        except (TypeError, ValueError):
            continue
        if start_ms + interval_ms > current_ms:
            continue
        if min(open_price, high, low, close) <= 0 or volume < 0 or turnover < 0:
            continue
        if high < max(open_price, close, low) or low > min(open_price, close, high):
            continue
        parsed.append(
            ClosedKline(
                timestamp_ms=start_ms,
                open=open_price,
                high=high,
                low=low,
                close=close,
                volume=volume,
                amount=turnover,
            )
        )
    parsed.sort(key=lambda row: row.timestamp_ms)
    deduped: list[ClosedKline] = []
    seen: set[int] = set()
    for row in parsed:
        if row.timestamp_ms in seen:
            continue
        seen.add(row.timestamp_ms)
        deduped.append(row)
    if len(deduped) >= 2:
        gaps = [right.timestamp_ms - left.timestamp_ms for left, right in zip(deduped, deduped[1:])]
        if any(gap != interval_ms for gap in gaps):
            raise ValueError("Bybit closed-kline sequence contains a time gap")
    return tuple(deduped)


async def fetch_closed_bybit_klines(
    symbol: str,
    *,
    interval_minutes: int = 5,
    limit: int = 400,
    timeout_seconds: float = 8.0,
) -> tuple[ClosedKline, ...]:
    if interval_minutes not in {1, 3, 5, 15, 30, 60, 120, 240, 360, 720}:
        raise ValueError("unsupported Bybit kline interval")
    if not 64 <= limit <= 1000:
        raise ValueError("kline limit must be within 64..1000")
    if timeout_seconds <= 0:
        raise ValueError("timeout_seconds must be positive")

    params = {
        "category": "linear",
        "symbol": bybit_linear_symbol(symbol),
        "interval": str(interval_minutes),
        "limit": str(limit + 1 if limit < 1000 else limit),
    }
    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        response = await client.get(BYBIT_KLINE_URL, params=params)
        response.raise_for_status()
        payload = response.json()
    if not isinstance(payload, dict) or int(payload.get("retCode", -1)) != 0:
        raise RuntimeError("Bybit kline request failed")
    result = payload.get("result")
    raw_rows = result.get("list") if isinstance(result, dict) else None
    if not isinstance(raw_rows, list):
        raise RuntimeError("Bybit kline response missing result.list")

    closed = closed_klines_from_bybit_rows(
        raw_rows,
        interval_seconds=interval_minutes * 60,
    )
    if len(closed) < 64:
        raise RuntimeError("insufficient closed Bybit kline history for Kronos")
    return closed[-limit:]


def build_kronos_request_payload(
    symbol: str,
    candles: Sequence[ClosedKline],
    *,
    interval_minutes: int = 5,
    pred_len: int = 12,
    sample_count: int = 4,
) -> dict[str, object]:
    if len(candles) < 64:
        raise ValueError("Kronos requires at least 64 closed candles")
    if pred_len <= 0 or sample_count <= 0:
        raise ValueError("pred_len and sample_count must be positive")
    return {
        "instrument_id": veto_instrument_id(symbol),
        "interval_seconds": interval_minutes * 60,
        "pred_len": pred_len,
        "sample_count": sample_count,
        "candles": [asdict(row) for row in candles],
        "source": KRONOS_MARKET_DATA_VERSION,
    }
