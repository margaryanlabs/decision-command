from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from statistics import median

from .models import BookTop, TradeEvent
from .venue_context import VenueContext


def clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


@dataclass(slots=True)
class DataQualityScore:
    score: float
    status: str
    freshness_score: float
    time_integrity_score: float
    book_sanity_score: float
    depth_score: float
    venue_coverage_score: float
    consensus_score: float
    trade_order_score: float
    reasons: list[str]

    @property
    def execution_gate(self) -> str:
        if self.status == "INVALID":
            return "VETO"
        if self.status == "DEGRADED":
            return "REVIEW"
        return "PASS"


def _freshness(book: BookTop, now: datetime) -> float:
    age = (now - book.ts).total_seconds()
    if age < -1.0:
        return 0.0
    if age <= 1.5:
        return 100.0
    if age <= 5:
        return 75.0
    if age <= 10:
        return 40.0
    return 0.0


def _time_integrity(book: BookTop, trades: list[TradeEvent], now: datetime) -> tuple[float, list[str]]:
    reasons: list[str] = []
    future_skew = (book.ts - now).total_seconds()
    if future_skew > 1.0:
        return 0.0, [f"Primary order-book timestamp is {future_skew:.2f}s in the future; exchange clock integrity is invalid."]

    book_lag = (book.received_ts - book.ts).total_seconds()
    if book_lag < -1.0:
        return 0.0, [f"Order-book receive time precedes exchange timestamp by {abs(book_lag):.2f}s."]
    if book_lag > 10:
        return 0.0, [f"Order-book transport latency is extreme ({book_lag:.1f}s)."]

    score = 100.0
    if book_lag > 5:
        score = min(score, 35.0)
        reasons.append(f"Order-book transport latency is high ({book_lag:.1f}s).")
    elif book_lag > 2:
        score = min(score, 70.0)
        reasons.append(f"Order-book transport latency is elevated ({book_lag:.1f}s).")

    if trades:
        future = [t for t in trades if (t.ts - now).total_seconds() > 1.5]
        if future:
            return 0.0, ["One or more trade timestamps are materially in the future."]
        lags = [max(0.0, (t.received_ts - t.ts).total_seconds()) for t in trades]
        worst = max(lags, default=0.0)
        if worst > 10:
            return 0.0, [f"Trade transport latency is extreme ({worst:.1f}s max)."]
        if worst > 5:
            score = min(score, 35.0)
            reasons.append(f"Trade transport latency is high ({worst:.1f}s max).")
        elif worst > 2:
            score = min(score, 70.0)
            reasons.append(f"Trade transport latency is elevated ({worst:.1f}s max).")
    return score, reasons


def _book_sanity(book: BookTop) -> tuple[float, list[str]]:
    reasons: list[str] = []
    if not book.bids or not book.asks:
        return 0.0, ["Order book is missing one side."]
    if book.best_bid <= 0 or book.best_ask <= 0:
        return 0.0, ["Order book contains non-positive top prices."]
    if book.best_bid >= book.best_ask:
        return 0.0, ["Order book is crossed or locked."]
    if any(p <= 0 or q < 0 for p, q in (*book.bids, *book.asks)):
        reasons.append("Order book contains invalid price/size levels.")
    spread_bps = (book.best_ask - book.best_bid) / book.mid * 10_000 if book.mid > 0 else 10_000
    score = 100.0
    if spread_bps > 40:
        score -= 55
        reasons.append(f"Top-of-book spread is abnormally wide ({spread_bps:.1f} bps).")
    elif spread_bps > 15:
        score -= 25
        reasons.append(f"Top-of-book spread is elevated ({spread_bps:.1f} bps).")
    return clamp(score), reasons


def _depth(book: BookTop) -> tuple[float, list[str]]:
    bid_notional = sum(p * q for p, q in book.bids[:10])
    ask_notional = sum(p * q for p, q in book.asks[:10])
    total = bid_notional + ask_notional
    if total <= 0:
        return 0.0, ["Visible order-book depth is empty."]
    if total < 25_000:
        return 35.0, ["Visible top-10 depth is very thin."]
    if total < 100_000:
        return 65.0, ["Visible top-10 depth is below the preferred operating range."]
    return 100.0, []


def _venue_coverage(rows: list[VenueContext]) -> tuple[float, list[str]]:
    healthy = [r for r in rows if r.mid > 0]
    n = len({r.venue for r in healthy})
    if n >= 4:
        return 100.0, []
    if n == 3:
        return 85.0, ["One configured venue is missing from consensus."]
    if n == 2:
        return 60.0, ["Cross-venue coverage is limited to two venues."]
    if n == 1:
        return 35.0, ["Only one venue is available; consensus confidence is limited."]
    return 0.0, ["No external venue context is available."]


def _consensus(rows: list[VenueContext]) -> tuple[float, list[str]]:
    prices = [r.mid for r in rows if r.mid > 0]
    if len(prices) < 2:
        return (40.0 if prices else 0.0), ["Insufficient venues for price-consensus validation."]
    m = median(prices)
    deviations = [abs(p - m) / m * 10_000 for p in prices if m > 0]
    worst = max(deviations, default=0.0)
    if worst <= 5:
        return 100.0, []
    if worst <= 12:
        return 75.0, [f"Venue price dispersion is elevated ({worst:.1f} bps)."]
    if worst <= 25:
        return 45.0, [f"Venue consensus is weak ({worst:.1f} bps max deviation)."]
    return 10.0, [f"Venue consensus is materially broken ({worst:.1f} bps max deviation)."]


def _trade_order(trades: list[TradeEvent]) -> tuple[float, list[str]]:
    if len(trades) < 2:
        return 70.0, ["Trade sequence sample is too small for ordering validation."]
    inversions = sum(1 for a, b in zip(trades, trades[1:]) if b.ts < a.ts)
    ratio = inversions / max(1, len(trades) - 1)
    if ratio == 0:
        return 100.0, []
    if ratio <= 0.02:
        return 80.0, ["Minor out-of-order trade events detected."]
    if ratio <= 0.10:
        return 45.0, ["Material out-of-order trade events detected."]
    return 10.0, ["Trade event ordering is unreliable."]


def assess_data_quality(book: BookTop, trades: list[TradeEvent], rows: list[VenueContext], *, now: datetime | None = None) -> DataQualityScore:
    now = now or datetime.now(timezone.utc)
    freshness = _freshness(book, now)
    time_integrity, time_reasons = _time_integrity(book, trades, now)
    book_sanity, book_reasons = _book_sanity(book)
    depth, depth_reasons = _depth(book)
    coverage, coverage_reasons = _venue_coverage(rows)
    consensus, consensus_reasons = _consensus(rows)
    trade_order, order_reasons = _trade_order(trades)

    score = (
        freshness * 0.18
        + time_integrity * 0.12
        + book_sanity * 0.20
        + depth * 0.12
        + coverage * 0.13
        + consensus * 0.15
        + trade_order * 0.10
    )
    fatal = freshness <= 0 or time_integrity <= 0 or book_sanity <= 0
    hard_degraded = consensus < 50 or coverage <= 35 or trade_order < 45 or depth <= 35 or freshness < 75 or time_integrity < 60
    status = "INVALID" if fatal or score < 45 else "DEGRADED" if hard_degraded or score < 72 else "GOOD"
    reasons = [*time_reasons, *book_reasons, *depth_reasons, *coverage_reasons, *consensus_reasons, *order_reasons]
    raw_age = (now - book.ts).total_seconds()
    if freshness < 100 and raw_age >= 0:
        reasons.insert(0, f"Primary order-book snapshot age is {raw_age:.1f}s.")
    if not reasons:
        reasons.append("Observed feeds pass freshness, clock/latency, book, depth, ordering and venue-consensus checks.")
    return DataQualityScore(round(score, 2), status, freshness, time_integrity, book_sanity, depth, coverage, consensus, trade_order, reasons)
