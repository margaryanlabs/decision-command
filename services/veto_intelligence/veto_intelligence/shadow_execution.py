from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal, Sequence

Side = Literal["BUY", "SELL"]
ExitReason = Literal["STOP", "TARGET", "TIME", "UNFILLED", "OPEN"]


@dataclass(frozen=True)
class BookLevel:
    price: Decimal
    qty: Decimal


@dataclass(frozen=True)
class BookSnapshot:
    bids: Sequence[BookLevel]
    asks: Sequence[BookLevel]

    @property
    def best_bid(self) -> Decimal:
        if not self.bids:
            raise ValueError("book has no bids")
        return self.bids[0].price

    @property
    def best_ask(self) -> Decimal:
        if not self.asks:
            raise ValueError("book has no asks")
        return self.asks[0].price

    @property
    def mid(self) -> Decimal:
        return (self.best_bid + self.best_ask) / Decimal("2")


@dataclass(frozen=True)
class SimulatedFill:
    requested_qty: Decimal
    filled_qty: Decimal
    vwap: Decimal | None
    notional: Decimal
    unfilled_qty: Decimal
    slippage_bps_vs_mid: Decimal | None


@dataclass(frozen=True)
class ShadowTradeResult:
    side: Side
    entry: SimulatedFill
    exit_price: Decimal | None
    exit_reason: ExitReason
    gross_pnl_usd: Decimal
    fees_usd: Decimal
    funding_usd: Decimal
    net_pnl_usd: Decimal
    return_on_notional_bps: Decimal
    mfe_bps: Decimal
    mae_bps: Decimal


def _validate_book(book: BookSnapshot) -> None:
    if not book.bids or not book.asks:
        raise ValueError("two-sided book required")
    if book.best_bid <= 0 or book.best_ask <= 0:
        raise ValueError("book prices must be positive")
    if book.best_bid >= book.best_ask:
        raise ValueError("crossed or locked book is not executable")
    for level in tuple(book.bids) + tuple(book.asks):
        if level.price <= 0 or level.qty < 0:
            raise ValueError("invalid book level")


def simulate_market_fill(book: BookSnapshot, *, side: Side, quantity: Decimal) -> SimulatedFill:
    """Walk visible depth and return conservative VWAP for a marketable shadow order."""
    _validate_book(book)
    if quantity <= 0:
        raise ValueError("quantity must be positive")
    levels = book.asks if side == "BUY" else book.bids
    remaining = quantity
    filled = Decimal("0")
    notional = Decimal("0")
    for level in levels:
        if remaining <= 0:
            break
        take = min(remaining, level.qty)
        if take <= 0:
            continue
        filled += take
        notional += take * level.price
        remaining -= take
    if filled <= 0:
        return SimulatedFill(quantity, Decimal("0"), None, Decimal("0"), quantity, None)
    vwap = notional / filled
    mid = book.mid
    direction = Decimal("1") if side == "BUY" else Decimal("-1")
    slippage = direction * (vwap - mid) / mid * Decimal("10000")
    return SimulatedFill(quantity, filled, vwap, notional, remaining, slippage)


def _path_extremes(side: Side, entry: Decimal, prices: Iterable[Decimal]) -> tuple[Decimal, Decimal]:
    values = [p for p in prices if p > 0]
    if not values:
        return Decimal("0"), Decimal("0")
    if side == "BUY":
        favorable = (max(values) - entry) / entry * Decimal("10000")
        adverse = (min(values) - entry) / entry * Decimal("10000")
    else:
        favorable = (entry - min(values)) / entry * Decimal("10000")
        adverse = (entry - max(values)) / entry * Decimal("10000")
    return max(Decimal("0"), favorable), min(Decimal("0"), adverse)


def resolve_shadow_trade(
    *,
    side: Side,
    entry_fill: SimulatedFill,
    stop_price: Decimal,
    target_price: Decimal,
    future_prices: Sequence[Decimal],
    taker_fee_bps: Decimal,
    funding_bps: Decimal = Decimal("0"),
    time_exit_price: Decimal | None = None,
) -> ShadowTradeResult:
    """Resolve first-touch stop/target with explicit costs and path excursions.

    This deliberately avoids intra-bar lookahead: callers must provide an ordered path
    at the sampling granularity used for shadow evaluation. The first barrier touched wins.
    """
    if entry_fill.filled_qty <= 0 or entry_fill.vwap is None:
        return ShadowTradeResult(side, entry_fill, None, "UNFILLED", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"))
    if entry_fill.unfilled_qty > 0:
        return ShadowTradeResult(side, entry_fill, None, "UNFILLED", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"))
    entry = entry_fill.vwap
    if stop_price <= 0 or target_price <= 0:
        raise ValueError("stop and target must be positive")
    if side == "BUY" and not (stop_price < entry < target_price):
        raise ValueError("invalid long stop/target geometry")
    if side == "SELL" and not (target_price < entry < stop_price):
        raise ValueError("invalid short stop/target geometry")

    exit_price: Decimal | None = None
    reason: ExitReason = "OPEN"
    traversed: list[Decimal] = []
    for px in future_prices:
        if px <= 0:
            continue
        traversed.append(px)
        if side == "BUY":
            if px <= stop_price:
                exit_price, reason = stop_price, "STOP"
                break
            if px >= target_price:
                exit_price, reason = target_price, "TARGET"
                break
        else:
            if px >= stop_price:
                exit_price, reason = stop_price, "STOP"
                break
            if px <= target_price:
                exit_price, reason = target_price, "TARGET"
                break
    if exit_price is None and time_exit_price is not None and time_exit_price > 0:
        exit_price, reason = time_exit_price, "TIME"
        traversed.append(time_exit_price)

    mfe_bps, mae_bps = _path_extremes(side, entry, traversed)
    if exit_price is None:
        return ShadowTradeResult(side, entry_fill, None, reason, Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), mfe_bps, mae_bps)

    qty = entry_fill.filled_qty
    gross = (exit_price - entry) * qty if side == "BUY" else (entry - exit_price) * qty
    exit_notional = exit_price * qty
    fees = (entry_fill.notional + exit_notional) * taker_fee_bps / Decimal("10000")
    funding = entry_fill.notional * funding_bps / Decimal("10000")
    net = gross - fees - funding
    return_bps = net / entry_fill.notional * Decimal("10000") if entry_fill.notional > 0 else Decimal("0")
    return ShadowTradeResult(side, entry_fill, exit_price, reason, gross, fees, funding, net, return_bps, mfe_bps, mae_bps)
