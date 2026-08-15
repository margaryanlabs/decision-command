from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import sqrt
from typing import Literal, Sequence

VolBucket = Literal["LOW", "MEDIUM", "HIGH", "EXTREME"]
LiquidityBucket = Literal["THIN", "NORMAL", "DEEP"]
MicrostructureBucket = Literal["BALANCED", "BUY_PRESSURE", "SELL_PRESSURE", "DISLOCATED"]
SessionBucket = Literal["ASIA", "EUROPE", "US", "OFF_HOURS"]


@dataclass(frozen=True)
class MarketContextInput:
    returns_bps: Sequence[Decimal]
    spread_bps: Decimal
    visible_depth_usd: Decimal
    order_book_imbalance: Decimal
    trade_intensity_per_minute: Decimal
    utc_hour: int


@dataclass(frozen=True)
class EncodedMarketContext:
    volatility_bucket: VolBucket
    liquidity_bucket: LiquidityBucket
    microstructure_bucket: MicrostructureBucket
    session_bucket: SessionBucket
    realized_vol_bps: Decimal
    confidence: Decimal
    reasons: tuple[str, ...]


def _realized_vol(values: Sequence[Decimal]) -> Decimal:
    clean = [float(v) for v in values]
    if len(clean) < 5:
        return Decimal("0")
    mean = sum(clean) / len(clean)
    var = sum((x - mean) ** 2 for x in clean) / max(1, len(clean) - 1)
    return Decimal(str(sqrt(var)))


def _session(hour: int) -> SessionBucket:
    if hour < 0 or hour > 23:
        raise ValueError("utc_hour must be between 0 and 23")
    if 0 <= hour < 7:
        return "ASIA"
    if 7 <= hour < 13:
        return "EUROPE"
    if 13 <= hour < 21:
        return "US"
    return "OFF_HOURS"


def encode_market_context(inp: MarketContextInput) -> EncodedMarketContext:
    if inp.spread_bps < 0 or inp.visible_depth_usd < 0 or inp.trade_intensity_per_minute < 0:
        raise ValueError("market context inputs must be non-negative where applicable")
    if inp.order_book_imbalance < Decimal("-1") or inp.order_book_imbalance > Decimal("1"):
        raise ValueError("order_book_imbalance must be in [-1, 1]")

    vol = _realized_vol(inp.returns_bps)
    if vol < Decimal("4"):
        vol_bucket: VolBucket = "LOW"
    elif vol < Decimal("10"):
        vol_bucket = "MEDIUM"
    elif vol < Decimal("25"):
        vol_bucket = "HIGH"
    else:
        vol_bucket = "EXTREME"

    if inp.visible_depth_usd < Decimal("50000") or inp.spread_bps > Decimal("12"):
        liq: LiquidityBucket = "THIN"
    elif inp.visible_depth_usd >= Decimal("500000") and inp.spread_bps <= Decimal("4"):
        liq = "DEEP"
    else:
        liq = "NORMAL"

    reasons: list[str] = []
    dislocated = inp.spread_bps >= Decimal("20") or (liq == "THIN" and vol_bucket == "EXTREME")
    if dislocated:
        micro: MicrostructureBucket = "DISLOCATED"
        reasons.append("spread/depth/volatility imply microstructure dislocation")
    elif inp.order_book_imbalance >= Decimal("0.25") and inp.trade_intensity_per_minute >= Decimal("20"):
        micro = "BUY_PRESSURE"
        reasons.append("persistent positive book imbalance with active tape")
    elif inp.order_book_imbalance <= Decimal("-0.25") and inp.trade_intensity_per_minute >= Decimal("20"):
        micro = "SELL_PRESSURE"
        reasons.append("persistent negative book imbalance with active tape")
    else:
        micro = "BALANCED"
        reasons.append("no strong directional microstructure pressure")

    # Context confidence is not trade confidence. It expresses classification quality only.
    sample_factor = min(Decimal("1"), Decimal(len(inp.returns_bps)) / Decimal("60"))
    liquidity_factor = Decimal("1") if liq != "THIN" else Decimal("0.65")
    dislocation_factor = Decimal("0.50") if micro == "DISLOCATED" else Decimal("1")
    confidence = max(Decimal("0"), min(Decimal("1"), sample_factor * liquidity_factor * dislocation_factor))

    return EncodedMarketContext(
        volatility_bucket=vol_bucket,
        liquidity_bucket=liq,
        microstructure_bucket=micro,
        session_bucket=_session(inp.utc_hour),
        realized_vol_bps=vol,
        confidence=confidence,
        reasons=tuple(reasons),
    )
