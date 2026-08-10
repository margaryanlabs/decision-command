from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from math import sqrt
from statistics import mean, pstdev

from .models import BookTop, LiquidationEvent, TradeEvent


def clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def zscore(value: float, history: list[float] | deque[float], floor: float = 1e-9) -> float:
    xs = list(history)
    if len(xs) < 10:
        return 0.0
    sd = pstdev(xs)
    return 0.0 if sd < floor else (value - mean(xs)) / sd


def depth_usd(levels: list[tuple[float, float]], mid: float, bps: float, is_bid: bool) -> float:
    if mid <= 0:
        return 0.0
    threshold = mid * (1 - bps / 10_000) if is_bid else mid * (1 + bps / 10_000)
    chosen = [p * q for p, q in levels if (p >= threshold if is_bid else p <= threshold)]
    return sum(chosen)


def book_metrics(book: BookTop) -> dict[str, float]:
    mid = book.mid
    bid10 = depth_usd(book.bids, mid, 10, True)
    ask10 = depth_usd(book.asks, mid, 10, False)
    total10 = bid10 + ask10
    imbalance = 0.0 if total10 <= 0 else (bid10 - ask10) / total10
    spread_bps = 0.0 if mid <= 0 else (book.best_ask - book.best_bid) / mid * 10_000
    bid_qty = book.bids[0][1] if book.bids else 0.0
    ask_qty = book.asks[0][1] if book.asks else 0.0
    denom = bid_qty + ask_qty
    microprice = mid if denom <= 0 else (book.best_ask * bid_qty + book.best_bid * ask_qty) / denom
    microprice_edge_bps = 0.0 if mid <= 0 else (microprice - mid) / mid * 10_000
    return {
        "mid": mid,
        "bid_depth_usd_10bps": bid10,
        "ask_depth_usd_10bps": ask10,
        "depth_imbalance": imbalance,
        "spread_bps": spread_bps,
        "microprice": microprice,
        "microprice_edge_bps": microprice_edge_bps,
    }


def order_flow_imbalance(trades: list[TradeEvent]) -> tuple[float, float]:
    buy = sum(t.notional_usd for t in trades if t.side == "buy")
    sell = sum(t.notional_usd for t in trades if t.side == "sell")
    total = buy + sell
    return (0.0 if total <= 0 else (buy - sell) / total, buy - sell)


def liquidation_pressure(liquidations: list[LiquidationEvent]) -> tuple[float, float, float]:
    longs = sum(x.notional_usd for x in liquidations if x.liquidated_side == "long")
    shorts = sum(x.notional_usd for x in liquidations if x.liquidated_side == "short")
    total = longs + shorts
    skew = 0.0 if total <= 0 else (shorts - longs) / total
    return total, longs, skew


@dataclass(slots=True)
class RollingFeatureState:
    depth_history: deque[float]
    liquidation_history: deque[float]
    oi_change_history: deque[float]
    funding_history: deque[float]
    return_history: deque[float]

    @classmethod
    def create(cls, maxlen: int = 720) -> "RollingFeatureState":
        return cls(*(deque(maxlen=maxlen) for _ in range(5)))


def build_features(
    book: BookTop,
    trades: list[TradeEvent],
    liquidations: list[LiquidationEvent],
    *,
    oi_change_pct: float = 0.0,
    funding_rate: float = 0.0,
    venue_dislocation_bps: float = 0.0,
    return_bps: float = 0.0,
    state: RollingFeatureState,
) -> dict[str, float]:
    bm = book_metrics(book)
    ofi, cvd = order_flow_imbalance(trades)
    liq_total, _, liq_skew = liquidation_pressure(liquidations)
    total_depth = bm["bid_depth_usd_10bps"] + bm["ask_depth_usd_10bps"]
    liquidity_vacuum_z = -zscore(total_depth, state.depth_history)
    liquidation_z = zscore(liq_total, state.liquidation_history)
    oi_shock_z = zscore(oi_change_pct, state.oi_change_history)
    funding_z = zscore(funding_rate, state.funding_history)
    vol_now = abs(return_bps)
    volatility_shock_z = zscore(vol_now, state.return_history)
    crowding = clamp(abs(funding_z) * 16 + max(0.0, oi_shock_z) * 14 + abs(liq_skew) * 20, 0, 100)
    integrity = clamp(
        max(0.0, liquidity_vacuum_z) * 15
        + max(0.0, volatility_shock_z) * 12
        + abs(venue_dislocation_bps) * 1.5
        + abs(bm["depth_imbalance"]) * 22,
        0,
        100,
    )
    state.depth_history.append(total_depth)
    state.liquidation_history.append(liq_total)
    state.oi_change_history.append(oi_change_pct)
    state.funding_history.append(funding_rate)
    state.return_history.append(vol_now)
    return {
        **bm,
        "order_flow_imbalance": ofi,
        "cvd_usd": cvd,
        "liquidation_notional_usd": liq_total,
        "liquidation_skew": liq_skew,
        "liquidation_pressure_z": liquidation_z,
        "liquidity_vacuum_z": liquidity_vacuum_z,
        "oi_change_pct": oi_change_pct,
        "oi_shock_z": oi_shock_z,
        "funding_rate": funding_rate,
        "funding_z": funding_z,
        "crowding_score": crowding,
        "venue_dislocation_bps": venue_dislocation_bps,
        "volatility_shock_z": volatility_shock_z,
        "market_integrity_score": 100 - integrity,
        "return_bps": return_bps,
    }
