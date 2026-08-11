from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Literal

Side = Literal["buy", "sell"]
Venue = Literal["bybit", "binance", "okx", "hyperliquid"]


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(slots=True)
class TradeEvent:
    venue: Venue
    symbol: str
    ts: datetime
    price: float
    size: float
    side: Side
    received_ts: datetime = field(default_factory=utc_now)

    @property
    def notional_usd(self) -> float:
        return self.price * self.size


@dataclass(slots=True)
class LiquidationEvent:
    venue: Venue
    symbol: str
    ts: datetime
    price: float
    size: float
    liquidated_side: Literal["long", "short"]
    received_ts: datetime = field(default_factory=utc_now)

    @property
    def notional_usd(self) -> float:
        return self.price * self.size


@dataclass(slots=True)
class BookTop:
    venue: Venue
    symbol: str
    ts: datetime
    bids: list[tuple[float, float]]
    asks: list[tuple[float, float]]
    received_ts: datetime = field(default_factory=utc_now)

    @property
    def best_bid(self) -> float:
        return self.bids[0][0] if self.bids else 0.0

    @property
    def best_ask(self) -> float:
        return self.asks[0][0] if self.asks else 0.0

    @property
    def mid(self) -> float:
        return (self.best_bid + self.best_ask) / 2 if self.best_bid and self.best_ask else 0.0
