from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Iterable, Mapping


@dataclass(frozen=True)
class NormalizedProviderPosition:
    instrument: str
    asset: str
    signed_notional_usd: float
    factor_exposures: dict[str, float]
    source: str


def _finite(value: Any, *, field: str) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{field} must be numeric") from exc
    if not math.isfinite(number):
        raise ValueError(f"{field} must be finite")
    return number


def _asset_from_symbol(symbol: str) -> str:
    clean = symbol.upper().replace("-", "").replace("/", "")
    for quote in ("USDT", "USDC", "USD", "BUSD"):
        if clean.endswith(quote) and len(clean) > len(quote):
            return clean[: -len(quote)]
    return clean


def _factors(asset: str) -> dict[str, float]:
    if asset in {"BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK"}:
        return {"crypto_beta": 1.0}
    return {}


def normalize_binance_positions(rows: Iterable[Mapping[str, Any]]) -> list[NormalizedProviderPosition]:
    """Normalize Binance read-only position-risk rows without credentials or order rights."""
    normalized: list[NormalizedProviderPosition] = []
    for row in rows:
        symbol = str(row.get("symbol") or "").strip().upper()
        if not symbol:
            continue
        amount = _finite(row.get("positionAmt", 0), field="positionAmt")
        if amount == 0:
            continue
        mark = _finite(row.get("markPrice") or row.get("entryPrice"), field="markPrice")
        if mark <= 0:
            raise ValueError("markPrice must be positive")
        asset = _asset_from_symbol(symbol)
        normalized.append(NormalizedProviderPosition(symbol, asset, amount * mark, _factors(asset), "BINANCE"))
    return normalized


def normalize_bybit_positions(rows: Iterable[Mapping[str, Any]]) -> list[NormalizedProviderPosition]:
    """Normalize Bybit V5 read-only position rows; Buy is positive and Sell is negative."""
    normalized: list[NormalizedProviderPosition] = []
    for row in rows:
        symbol = str(row.get("symbol") or "").strip().upper()
        if not symbol:
            continue
        size = _finite(row.get("size", 0), field="size")
        if size == 0:
            continue
        mark = _finite(row.get("markPrice") or row.get("avgPrice"), field="markPrice")
        if mark <= 0:
            raise ValueError("markPrice must be positive")
        side = str(row.get("side") or "").upper()
        if side not in {"BUY", "SELL"}:
            raise ValueError("Bybit side must be Buy or Sell")
        signed = size * mark * (1.0 if side == "BUY" else -1.0)
        asset = _asset_from_symbol(symbol)
        normalized.append(NormalizedProviderPosition(symbol, asset, signed, _factors(asset), "BYBIT"))
    return normalized


def normalized_positions_payload(positions: Iterable[NormalizedProviderPosition]) -> list[dict[str, Any]]:
    return [
        {
            "instrument": item.instrument,
            "asset": item.asset,
            "signed_notional_usd": item.signed_notional_usd,
            "factor_exposures": dict(item.factor_exposures),
            "source": item.source,
        }
        for item in positions
    ]
