from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum
from math import isfinite
from typing import Iterable


EXECUTION_MODEL_VERSION = "cross-venue-book-walk-v2"


class ExecutionSide(StrEnum):
    BUY = "BUY"
    SELL = "SELL"


@dataclass(slots=True, frozen=True)
class VenueBook:
    venue: str
    observed_at: datetime
    bids: tuple[tuple[float, float], ...]
    asks: tuple[tuple[float, float], ...]
    fee_bps: float
    quality: float
    available: bool = True
    instrument_id: str | None = None


@dataclass(slots=True, frozen=True)
class VenueExecution:
    venue: str
    notional_usd: float
    average_price: float
    fee_bps: float
    effective_cost_bps: float


@dataclass(slots=True, frozen=True)
class ExecutionAssessment:
    requested_notional_usd: float
    filled_notional_usd: float
    fill_ratio: float
    reference_price: float | None
    average_price: float | None
    slippage_bps: float | None
    fees_bps: float | None
    total_execution_cost_bps: float | None
    liquidity_fragmentation: float | None
    venue_count: int
    recommended_venues: tuple[VenueExecution, ...]
    state: str
    quality: float
    observed_at: datetime
    model_version: str = EXECUTION_MODEL_VERSION
    side: ExecutionSide | None = None
    instrument_id: str | None = None


def _finite(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value)


def _valid_levels(levels: tuple[tuple[float, float], ...]) -> bool:
    # A snapshot already contains aggregated levels; repeated prices are ambiguous.
    return bool(levels) and all(
        len(level) == 2 and _finite(level[0]) and _finite(level[1])
        and level[0] > 0 and level[1] > 0 and isfinite(level[0] * level[1])
        for level in levels
    ) and len({level[0] for level in levels}) == len(levels)


def _eligible_books(
    books: Iterable[VenueBook], now: datetime, maximum_age: float, instrument_id: str | None
) -> list[VenueBook]:
    # Resolve the latest snapshot BEFORE validation: an outage must not resurrect
    # an older healthy book. Case/whitespace variants cannot duplicate liquidity.
    latest: dict[str, VenueBook] = {}
    conflicts: set[str] = set()
    for book in books:
        venue = book.venue.strip().casefold() if isinstance(book.venue, str) else ""
        if not venue or not isinstance(book.observed_at, datetime) or book.observed_at.utcoffset() is None:
            continue
        previous = latest.get(venue)
        if previous is None or book.observed_at > previous.observed_at:
            latest[venue] = book
            conflicts.discard(venue)
        elif book.observed_at == previous.observed_at and book != previous:
            conflicts.add(venue)
    eligible = []
    for venue, book in latest.items():
        if (
            venue in conflicts or not book.available
            or not _finite(book.quality) or not 50 <= book.quality <= 100
            or not _finite(book.fee_bps) or not 0 <= book.fee_bps < 10_000
            or not 0 <= (now - book.observed_at).total_seconds() <= maximum_age
            or (instrument_id is not None and book.instrument_id != instrument_id)
            or not _valid_levels(book.bids) or not _valid_levels(book.asks)
        ):
            continue
        if max(price for price, _ in book.bids) >= min(price for price, _ in book.asks):
            continue
        eligible.append(book)
    return eligible


def analyze_execution(
    books: Iterable[VenueBook],
    *,
    side: ExecutionSide,
    notional_usd: float,
    now: datetime | None = None,
    maximum_book_age_seconds: float = 5.0,
    instrument_id: str | None = None,
) -> ExecutionAssessment:
    """Walk finite, fresh displayed depth; never submit an order.

    Notional excludes fees. Fee inputs are nonnegative taker costs. Estimates
    assume the displayed depth remains available and do not promise a fill.
    Bind instrument_id to use the assessment in the pre-trade execution gate.
    """
    if not _finite(notional_usd) or notional_usd <= 0:
        raise ValueError("Position notional must be finite and positive")
    if not _finite(maximum_book_age_seconds) or maximum_book_age_seconds < 0:
        raise ValueError("Book age limit must be finite and nonnegative")
    side = ExecutionSide(side)
    now = now or datetime.now(timezone.utc)
    if now.utcoffset() is None:
        raise ValueError("Execution time must be timezone-aware")
    if instrument_id is not None and not instrument_id.strip():
        raise ValueError("Instrument identity cannot be blank")
    eligible = _eligible_books(books, now, maximum_book_age_seconds, instrument_id)
    raw_levels: list[tuple[float, float, str, float, float]] = []
    top_prices: list[float] = []
    quality_by_venue = {}
    for book in eligible:
        venue = book.venue.strip().casefold()
        quality_by_venue[venue] = book.quality
        levels = book.asks if side is ExecutionSide.BUY else book.bids
        top_prices.append((min if side is ExecutionSide.BUY else max)(price for price, _ in levels))
        for price, size in levels:
            multiplier = 1 + book.fee_bps / 10_000 if side is ExecutionSide.BUY else 1 - book.fee_bps / 10_000
            raw_levels.append((price * multiplier, price, venue, size, book.fee_bps))
    raw_levels.sort(key=lambda row: (row[0], row[2]), reverse=side is ExecutionSide.SELL)
    reference = (min(top_prices) if side is ExecutionSide.BUY else max(top_prices)) if top_prices else None
    remaining = notional_usd
    fills: dict[str, list[tuple[float, float, float]]] = {}
    acquired = filled = fees_usd = 0.0
    for _, price, venue, size, fee_bps in raw_levels:
        take = min(remaining, price * size)
        if take <= 0:
            continue
        acquired += take / price
        filled += take
        fees_usd += take * fee_bps / 10_000
        fills.setdefault(venue, []).append((take, price, fee_bps))
        remaining -= take
        if remaining <= 1e-9:
            break
    average = None if acquired <= 0 else filled / acquired
    direction = 1.0 if side is ExecutionSide.BUY else -1.0
    slippage = None if average is None or reference is None else max(0.0, direction * (average - reference) / reference * 10_000)
    weighted_fees = None if filled <= 0 else fees_usd / filled * 10_000
    allocations = [sum(take for take, _, _ in rows) for rows in fills.values()]
    fragmentation = None if filled <= 0 else 1.0 - sum((allocation / filled) ** 2 for allocation in allocations)
    routes: list[VenueExecution] = []
    for venue, rows in fills.items():
        venue_notional = sum(take for take, _, _ in rows)
        venue_qty = sum(take / price for take, price, _ in rows)
        venue_price = venue_notional / venue_qty
        venue_fee = sum(take * fee for take, _, fee in rows) / venue_notional
        venue_slippage = 0.0 if reference is None else max(0.0, direction * (venue_price - reference) / reference * 10_000)
        routes.append(VenueExecution(venue, round(venue_notional, 2), round(venue_price, 8),
            round(venue_fee, 4), round(venue_slippage + venue_fee, 4)))
    fill_ratio = min(1.0, filled / notional_usd)
    total_cost = None if slippage is None or weighted_fees is None else slippage + weighted_fees
    state = (
        "UNAVAILABLE" if not eligible else
        "INSUFFICIENT_LIQUIDITY" if fill_ratio < 0.999999 else
        "HIGH_IMPACT" if (total_cost or 0.0) > 25 else
        "CAUTION" if (total_cost or 0.0) > 10 else "EXECUTABLE"
    )
    quality = 0.0 if filled <= 0 else sum(
        sum(take for take, _, _ in rows) * quality_by_venue[venue]
        for venue, rows in fills.items()
    ) / filled
    return ExecutionAssessment(
        notional_usd, round(filled, 2), round(fill_ratio, 6), reference, average,
        slippage, weighted_fees, total_cost, fragmentation, len(eligible),
        tuple(sorted(routes, key=lambda row: (row.effective_cost_bps, row.venue))),
        state, round(quality, 1), now, side=side, instrument_id=instrument_id,
    )
