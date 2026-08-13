from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum
from typing import Iterable


EXECUTION_MODEL_VERSION = "cross-venue-book-walk-v1"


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


def analyze_execution(
    books: Iterable[VenueBook],
    *,
    side: ExecutionSide,
    notional_usd: float,
    now: datetime | None = None,
    maximum_book_age_seconds: float = 5.0,
) -> ExecutionAssessment:
    if notional_usd <= 0:
        raise ValueError("Position notional must be positive")
    now = now or datetime.now(timezone.utc)
    eligible = [
        book
        for book in books
        if book.available
        and book.quality >= 50
        and 0 <= (now - book.observed_at).total_seconds() <= maximum_book_age_seconds
    ]
    raw_levels: list[tuple[float, float, str, float, float]] = []
    top_prices: list[float] = []
    for book in eligible:
        levels = book.asks if side is ExecutionSide.BUY else book.bids
        if levels:
            top_prices.append(levels[0][0])
        for price, size in levels:
            if price > 0 and size > 0:
                effective = price * (1 + book.fee_bps / 10_000) if side is ExecutionSide.BUY else price * (1 - book.fee_bps / 10_000)
                raw_levels.append((effective, price, book.venue, size, book.fee_bps))
    raw_levels.sort(key=lambda row: row[0], reverse=side is ExecutionSide.SELL)
    reference = (min(top_prices) if side is ExecutionSide.BUY else max(top_prices)) if top_prices else None
    remaining = notional_usd
    fills: dict[str, list[tuple[float, float, float]]] = {}
    acquired = 0.0
    filled = 0.0
    fees_usd = 0.0
    for _, price, venue, size, fee_bps in raw_levels:
        available_notional = price * size
        take = min(remaining, available_notional)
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
    slippage = (
        None
        if average is None or reference is None
        else abs(average - reference) / reference * 10_000
    )
    weighted_fees = None if filled <= 0 else fees_usd / filled * 10_000
    allocations = [sum(take for take, _, _ in rows) for rows in fills.values()]
    hhi = None if filled <= 0 else sum((allocation / filled) ** 2 for allocation in allocations)
    fragmentation = None if hhi is None else 1.0 - hhi
    routes: list[VenueExecution] = []
    for venue, rows in fills.items():
        venue_notional = sum(take for take, _, _ in rows)
        venue_qty = sum(take / price for take, price, _ in rows)
        venue_price = venue_notional / venue_qty
        venue_fee = sum(take * fee for take, _, fee in rows) / venue_notional
        venue_slippage = 0.0 if reference is None else abs(venue_price - reference) / reference * 10_000
        routes.append(
            VenueExecution(
                venue,
                round(venue_notional, 2),
                round(venue_price, 8),
                round(venue_fee, 4),
                round(venue_slippage + venue_fee, 4),
            )
        )
    fill_ratio = filled / notional_usd
    total_cost = None if slippage is None or weighted_fees is None else slippage + weighted_fees
    state = (
        "INSUFFICIENT_LIQUIDITY"
        if fill_ratio < 0.99
        else "HIGH_IMPACT"
        if (total_cost or 0.0) > 25
        else "CAUTION"
        if (total_cost or 0.0) > 10
        else "EXECUTABLE"
    )
    quality = 0.0 if not eligible else sum(book.quality for book in eligible) / len(eligible)
    return ExecutionAssessment(
        notional_usd,
        round(filled, 2),
        round(fill_ratio, 6),
        reference,
        average,
        slippage,
        weighted_fees,
        total_cost,
        fragmentation,
        len(eligible),
        tuple(sorted(routes, key=lambda row: row.effective_cost_bps)),
        state,
        round(quality, 1),
        now,
    )
