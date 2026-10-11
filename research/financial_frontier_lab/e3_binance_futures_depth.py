"""Binance USD-M diff-depth adapter: offline protocol checks only.

The exchange's U/u/pu semantics differ from the generic singleton validator.
Input is caller-supplied JSON records; no downloads, live feeds or trading.
"""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation


class BinanceDepthError(ValueError):
    pass


@dataclass(frozen=True)
class BinanceDepthState:
    last_update_id: int
    bids: dict
    asks: dict
    bridged: bool = False
    applied: int = 0


def _parse_levels(rows, allow_zero=True):
    if not isinstance(rows, list):
        raise BinanceDepthError("levels must be lists")
    levels = {}
    for row in rows:
        if not isinstance(row, (list, tuple)) or len(row) != 2:
            raise BinanceDepthError("malformed level")
        try:
            p, q = Decimal(str(row[0])), Decimal(str(row[1]))
        except (InvalidOperation, ValueError, TypeError) as exc:
            raise BinanceDepthError("invalid level") from exc
        if not p.is_finite() or not q.is_finite() or p <= 0 or q < 0 or p in levels:
            raise BinanceDepthError("invalid or duplicate level")
        if q == 0 and not allow_zero:
            raise BinanceDepthError("zero snapshot quantity")
        levels[p] = q
    return levels


def _check_book(bids, asks):
    if not bids or not asks or max(bids) >= min(asks):
        raise BinanceDepthError("empty or crossed/locked book")


def from_snapshot(snapshot):
    """Snapshot must be independently authenticated to the matching instrument."""
    if not isinstance(snapshot, dict):
        raise BinanceDepthError("invalid snapshot")
    seq = snapshot.get("lastUpdateId")
    if type(seq) is not int or seq < 0:
        raise BinanceDepthError("invalid snapshot sequence")
    bids = _parse_levels(snapshot.get("bids"), allow_zero=False)
    asks = _parse_levels(snapshot.get("asks"), allow_zero=False)
    _check_book(bids, asks)
    return BinanceDepthState(seq, bids, asks)


def apply_diff(state, event):
    """Binance futures diff-depth bridge: U <= snapshot+1 <= u;
    subsequent events require pu == previous u. Discard stale events
    before the bridge. Any post-bridge stale/overlap is rejected.
    """
    if not isinstance(event, dict):
        raise BinanceDepthError("invalid event")
    first, last, prev = (event.get(k) for k in ("U", "u", "pu"))
    if any(type(v) is not int or v < 0 for v in (first, last, prev)):
        raise BinanceDepthError("missing or invalid sequence")
    if first > last:
        raise BinanceDepthError("inverted update range")
    if not state.bridged:
        if last < state.last_update_id + 1:
            return state
        if not (first <= state.last_update_id + 1 <= last):
            raise BinanceDepthError("snapshot-to-stream gap")
    elif prev != state.last_update_id or last <= state.last_update_id:
        raise BinanceDepthError("broken previous-update chain")
    bids, asks = dict(state.bids), dict(state.asks)
    for book, changes in ((bids, _parse_levels(event.get("b"))),
                          (asks, _parse_levels(event.get("a")))):
        for price, quantity in changes.items():
            if quantity == 0:
                book.pop(price, None)
            else:
                book[price] = quantity
    _check_book(bids, asks)
    return BinanceDepthState(last, bids, asks, True, state.applied + 1)


def replay(snapshot, events):
    state = from_snapshot(snapshot)
    for event in events:
        state = apply_diff(state, event)
    if not state.bridged:
        raise BinanceDepthError("no valid bridge event")
    return state
