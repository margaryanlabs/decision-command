"""E3.7 pre-registered, offline L2 hypothesis feature extractor.

Outputs descriptive contemporaneous book features ONLY. No forecasts, no
labels, no model fitting, no live execution, and no empirical alpha claims.
"""
import json
from decimal import Decimal

from research.financial_frontier_lab.e3_binance_futures_depth import (
    BinanceDepthError, apply_diff, from_snapshot,
)


def _str_decimal(value):
    return format(value, "f")


def book_features(state, *, levels=5):
    """Compute level-limited book imbalance and spread from a reconstructed book.

    Book imbalance is (sum bid quantity - sum ask quantity) / total quantity.
    The sums are over up to `levels` price levels on each side. This is not
    a future return predictor without a separately frozen OOS experiment.
    """
    if type(levels) is not int or levels < 1:
        raise ValueError("levels must be a positive integer")
    if not state.bridged:
        raise BinanceDepthError("cannot measure before snapshot bridge")
    bids = sorted(state.bids.items(), reverse=True)[:levels]
    asks = sorted(state.asks.items())[:levels]
    if not bids or not asks:
        raise BinanceDepthError("empty book")
    best_bid, best_ask = bids[0][0], asks[0][0]
    if best_bid >= best_ask:
        raise BinanceDepthError("crossed book")
    mid = (best_bid + best_ask) / Decimal(2)
    bid_depth = sum((qty for _, qty in bids), Decimal(0))
    ask_depth = sum((qty for _, qty in asks), Decimal(0))
    total = bid_depth + ask_depth
    if total <= 0:
        raise BinanceDepthError("zero depth")
    return {
        "sequence": state.last_update_id,
        "levels": levels,
        "best_bid": _str_decimal(best_bid),
        "best_ask": _str_decimal(best_ask),
        "mid": _str_decimal(mid),
        "spread_bps": _str_decimal((best_ask - best_bid) / mid * Decimal(10000)),
        "bid_depth": _str_decimal(bid_depth),
        "ask_depth": _str_decimal(ask_depth),
        "imbalance": _str_decimal((bid_depth - ask_depth) / total),
        "feature_time": "EVENT_ORDER_ONLY_NO_WALL_CLOCK",
        "research_only": True,
    }


def feature_series(snapshot, events, *, levels=5):
    """Yield features after each accepted diff update; skip pre-bridge stale events."""
    state = from_snapshot(snapshot)
    for event in events:
        new_state = apply_diff(state, event)
        if new_state.applied > state.applied:
            yield book_features(new_state, levels=levels)
        state = new_state


def ndjson_features(snapshot, events, *, levels=5):
    """Convenience for small fixtures. Use feature_series for large archives."""
    return "\n".join(json.dumps(x, sort_keys=True)
                     for x in feature_series(snapshot, events, levels=levels))
