"""Fail-closed offline L2 snapshot/delta integrity validation.

Research engineering only. This does NOT validate venue-specific exchange protocols,
licensed provenance, completeness of archival history, or predictive alpha.
"""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Iterable, Mapping


class L2IntegrityError(ValueError):
    """An order-book stream cannot be safely reconstructed."""


@dataclass(frozen=True)
class Delta:
    first_sequence: int
    last_sequence: int
    bids: Mapping[str, str]
    asks: Mapping[str, str]


def _levels(levels: Mapping[str, str]) -> dict[Decimal, Decimal]:
    out = {}
    for raw_price, raw_qty in levels.items():
        try:
            price, qty = Decimal(raw_price), Decimal(raw_qty)
        except (InvalidOperation, TypeError) as exc:
            raise L2IntegrityError("invalid numeric level") from exc
        if not price.is_finite() or not qty.is_finite() or price <= 0 or qty < 0:
            raise L2IntegrityError("nonfinite or invalid price/quantity")
        if price in out:
            raise L2IntegrityError("duplicate price")
        if qty:
            out[price] = qty
    return out


def _uncrossed(bids: dict, asks: dict) -> None:
    if not bids or not asks:
        raise L2IntegrityError("empty side")
    if max(bids) >= min(asks):
        raise L2IntegrityError("crossed or locked book")


def replay(snapshot_sequence: int, snapshot_bids: Mapping[str, str],
           snapshot_asks: Mapping[str, str], deltas: Iterable[Delta]) -> dict:
    """Strict contiguous sequence replay for a generic one-ID-per-update feed.

    A venue adapter MUST separately establish the venue's sequence semantics,
    snapshot bridging, checksums, timestamps and reset behavior. Never apply
    this generic validator directly to Binance U/u/pu or another venue without
    an audited adapter.
    """
    if type(snapshot_sequence) is not int or snapshot_sequence < 0:
        raise L2IntegrityError("invalid snapshot sequence")
    bids, asks = _levels(snapshot_bids), _levels(snapshot_asks)
    _uncrossed(bids, asks)
    current = snapshot_sequence
    count = 0
    for delta in deltas:
        if (type(delta.first_sequence) is not int or
                type(delta.last_sequence) is not int or
                delta.first_sequence != current + 1 or
                delta.last_sequence < delta.first_sequence):
            raise L2IntegrityError("gap, overlap or out-of-order update")
        # Fail closed on any non-singleton update until an adapter documents
        # exactly how ranges map to events.
        if delta.first_sequence != delta.last_sequence:
            raise L2IntegrityError("range semantics require venue adapter")
        new_bids, new_asks = dict(bids), dict(asks)
        for book, changes in ((new_bids, delta.bids), (new_asks, delta.asks)):
            for price, qty in _levels_with_zero(changes).items():
                if qty == 0:
                    book.pop(price, None)
                else:
                    book[price] = qty
        _uncrossed(new_bids, new_asks)
        bids, asks = new_bids, new_asks
        current = delta.last_sequence
        count += 1
    return {"last_sequence": current, "applied_updates": count,
            "best_bid": str(max(bids)), "best_ask": str(min(asks))}


def _levels_with_zero(levels: Mapping[str, str]) -> dict[Decimal, Decimal]:
    result = {}
    for raw_price, raw_qty in levels.items():
        try:
            price, qty = Decimal(raw_price), Decimal(raw_qty)
        except (InvalidOperation, TypeError) as exc:
            raise L2IntegrityError("invalid numeric delta") from exc
        if not price.is_finite() or not qty.is_finite() or price <= 0 or qty < 0:
            raise L2IntegrityError("invalid delta")
        if price in result:
            raise L2IntegrityError("duplicate delta price")
        result[price] = qty
    return result
