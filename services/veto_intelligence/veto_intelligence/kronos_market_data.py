from __future__ import annotations

from dataclasses import asdict, dataclass
from time import time
from typing import Any, Sequence

import httpx

BYBIT_KLINE_URL = "https://api.bybit.com/v5/market/kline"
BINANCE_US_KLINE_URL = "https://api.binance.us/api/v3/klines"
KRAKEN_OHLC_URL = "https://api.kraken.com/0/public/OHLC"
KRONOS_MARKET_DATA_VERSION = "public-closed-klines-v3-multisource"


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


def _validate_and_dedupe(rows: list[ClosedKline], *, interval_ms: int, source: str) -> tuple[ClosedKline, ...]:
    rows.sort(key=lambda row: row.timestamp_ms)
    deduped: list[ClosedKline] = []
    seen: set[int] = set()
    for row in rows:
        if row.timestamp_ms in seen:
            continue
        seen.add(row.timestamp_ms)
        deduped.append(row)
    if len(deduped) >= 2:
        gaps = [right.timestamp_ms - left.timestamp_ms for left, right in zip(deduped, deduped[1:])]
        if any(gap != interval_ms for gap in gaps):
            raise ValueError(f"{source} closed-kline sequence contains a time gap")
    return tuple(deduped)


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
        parsed.append(ClosedKline(start_ms, open_price, high, low, close, volume, turnover))
    return _validate_and_dedupe(parsed, interval_ms=interval_ms, source="Bybit")


def closed_klines_from_kraken_rows(
    rows: Sequence[Sequence[Any]],
    *,
    interval_seconds: int,
    now_ms: int | None = None,
) -> tuple[ClosedKline, ...]:
    """Normalize Kraken public OHLC rows as a read-only research fallback."""
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    current_ms = int(time() * 1000) if now_ms is None else int(now_ms)
    interval_ms = interval_seconds * 1000
    parsed: list[ClosedKline] = []
    for raw in rows:
        if len(raw) < 8:
            continue
        try:
            start_ms = int(float(raw[0]) * 1000)
            open_price = float(raw[1])
            high = float(raw[2])
            low = float(raw[3])
            close = float(raw[4])
            vwap = float(raw[5])
            volume = float(raw[6])
        except (TypeError, ValueError):
            continue
        if start_ms + interval_ms > current_ms:
            continue
        quote_amount = max(0.0, vwap * volume)
        if min(open_price, high, low, close) <= 0 or volume < 0 or quote_amount < 0:
            continue
        if high < max(open_price, close, low) or low > min(open_price, close, high):
            continue
        parsed.append(
            ClosedKline(
                start_ms,
                open_price,
                high,
                low,
                close,
                volume,
                quote_amount,
            )
        )
    return _validate_and_dedupe(parsed, interval_ms=interval_ms, source="Kraken")


def closed_klines_from_binance_rows(
    rows: Sequence[Sequence[Any]],
    *,
    interval_seconds: int,
    now_ms: int | None = None,
) -> tuple[ClosedKline, ...]:
    """Normalize Binance-compatible spot klines as a read-only research fallback.

    This source is deliberately not presented as perpetual-market evidence. It is
    used only when the preferred Bybit closed-kline endpoint is unreachable from
    the runtime region, so a venue-specific network block cannot stop VETO_CORE
    and Kronos research evidence entirely.
    """
    if interval_seconds <= 0:
        raise ValueError("interval_seconds must be positive")
    current_ms = int(time() * 1000) if now_ms is None else int(now_ms)
    interval_ms = interval_seconds * 1000
    parsed: list[ClosedKline] = []
    for raw in rows:
        if len(raw) < 8:
            continue
        try:
            start_ms = int(raw[0])
            open_price = float(raw[1])
            high = float(raw[2])
            low = float(raw[3])
            close = float(raw[4])
            volume = float(raw[5])
            close_ms = int(raw[6])
            quote_volume = float(raw[7])
        except (TypeError, ValueError):
            continue
        if close_ms > current_ms or start_ms + interval_ms > current_ms + 1_000:
            continue
        if min(open_price, high, low, close) <= 0 or volume < 0 or quote_volume < 0:
            continue
        if high < max(open_price, close, low) or low > min(open_price, close, high):
            continue
        parsed.append(ClosedKline(start_ms, open_price, high, low, close, volume, quote_volume))
    return _validate_and_dedupe(parsed, interval_ms=interval_ms, source="Binance.US")


def _kraken_pair(symbol: str) -> str:
    base = canonical_base_symbol(symbol)
    if base == "BTC":
        return "XBTUSD"
    return f"{base}USD"


def _binance_interval(interval_minutes: int) -> str:
    mapping = {
        1: "1m",
        3: "3m",
        5: "5m",
        15: "15m",
        30: "30m",
        60: "1h",
        120: "2h",
        240: "4h",
        360: "6h",
        720: "12h",
    }
    try:
        return mapping[interval_minutes]
    except KeyError as exc:
        raise ValueError("unsupported public kline interval") from exc


async def _fetch_bybit_klines(
    client: httpx.AsyncClient,
    symbol: str,
    *,
    interval_minutes: int,
    request_limit: int,
) -> tuple[ClosedKline, ...]:
    response = await client.get(
        BYBIT_KLINE_URL,
        params={
            "category": "linear",
            "symbol": bybit_linear_symbol(symbol),
            "interval": str(interval_minutes),
            "limit": str(request_limit),
        },
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict) or int(payload.get("retCode", -1)) != 0:
        raise RuntimeError("Bybit kline request failed")
    result = payload.get("result")
    raw_rows = result.get("list") if isinstance(result, dict) else None
    if not isinstance(raw_rows, list):
        raise RuntimeError("Bybit kline response missing result.list")
    return closed_klines_from_bybit_rows(raw_rows, interval_seconds=interval_minutes * 60)


async def _fetch_binance_us_klines(
    client: httpx.AsyncClient,
    symbol: str,
    *,
    interval_minutes: int,
    request_limit: int,
) -> tuple[ClosedKline, ...]:
    response = await client.get(
        BINANCE_US_KLINE_URL,
        params={
            "symbol": bybit_linear_symbol(symbol),
            "interval": _binance_interval(interval_minutes),
            "limit": str(request_limit),
        },
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, list):
        raise RuntimeError("Binance.US kline response is not a list")
    return closed_klines_from_binance_rows(payload, interval_seconds=interval_minutes * 60)


async def _fetch_kraken_klines(
    client: httpx.AsyncClient,
    symbol: str,
    *,
    interval_minutes: int,
) -> tuple[ClosedKline, ...]:
    response = await client.get(
        KRAKEN_OHLC_URL,
        params={
            "pair": _kraken_pair(symbol),
            "interval": str(interval_minutes),
        },
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict):
        raise RuntimeError("Kraken OHLC response is not an object")
    errors = payload.get("error")
    if isinstance(errors, list) and errors:
        raise RuntimeError("Kraken OHLC request failed")
    result = payload.get("result")
    if not isinstance(result, dict):
        raise RuntimeError("Kraken OHLC response missing result")
    raw_rows = next(
        (value for key, value in result.items() if key != "last" and isinstance(value, list)),
        None,
    )
    if not isinstance(raw_rows, list):
        raise RuntimeError("Kraken OHLC response missing candle rows")
    return closed_klines_from_kraken_rows(
        raw_rows,
        interval_seconds=interval_minutes * 60,
    )


async def fetch_closed_bybit_klines(
    symbol: str,
    *,
    interval_minutes: int = 5,
    limit: int = 400,
    timeout_seconds: float = 8.0,
) -> tuple[ClosedKline, ...]:
    """Fetch closed research candles from independent public sources.

    Bybit linear is preferred for perpetual-market continuity. Binance.US and
    Kraken USD spot are read-only research fallbacks used only when upstream
    network availability prevents the preferred source from returning a valid,
    contiguous closed-candle sequence.
    """
    _binance_interval(interval_minutes)
    if not 64 <= limit <= 999:
        raise ValueError("kline limit must be within 64..999")
    if timeout_seconds <= 0:
        raise ValueError("timeout_seconds must be positive")
    request_limit = limit + 1
    headers = {"User-Agent": "VETO-Intelligence/0.2"}
    errors: list[str] = []
    async with httpx.AsyncClient(timeout=timeout_seconds, headers=headers) as client:
        try:
            closed = await _fetch_bybit_klines(
                client,
                symbol,
                interval_minutes=interval_minutes,
                request_limit=request_limit,
            )
            if len(closed) >= 64:
                return closed[-limit:]
            errors.append("Bybit:insufficient_history")
        except (httpx.HTTPError, RuntimeError, ValueError, TypeError) as exc:
            errors.append(f"Bybit:{type(exc).__name__}")

        try:
            closed = await _fetch_binance_us_klines(
                client,
                symbol,
                interval_minutes=interval_minutes,
                request_limit=request_limit,
            )
            if len(closed) >= 64:
                return closed[-limit:]
            errors.append("Binance.US:insufficient_history")
        except (httpx.HTTPError, RuntimeError, ValueError, TypeError) as exc:
            errors.append(f"Binance.US:{type(exc).__name__}")

        try:
            closed = await _fetch_kraken_klines(
                client,
                symbol,
                interval_minutes=interval_minutes,
            )
            if len(closed) >= 64:
                return closed[-limit:]
            errors.append("Kraken:insufficient_history")
        except (httpx.HTTPError, RuntimeError, ValueError, TypeError) as exc:
            errors.append(f"Kraken:{type(exc).__name__}")

    raise RuntimeError("public kline providers unavailable: " + ",".join(errors))


def latest_closed_candle_ts(candles: Sequence[ClosedKline]) -> int:
    if not candles:
        raise ValueError("candles are required")
    return max(row.timestamp_ms for row in candles)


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
