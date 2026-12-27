"""Single-market perpetual adapter. All clocks use Unix milliseconds."""

import json
import math
import os
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from hashlib import sha256
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..canonical import ContractType, InstrumentRegistry, MarketType, NormalizedObservation

HOUR = 3_600_000
Timeframe = Literal["5m", "1h", "4h"]
INTERVAL_MS = {"5m": 300_000, "1h": HOUR, "4h": 4 * HOUR}
Venue = Literal["binance", "bybit", "okx", "hyperliquid", "deribit"]
VENUES = ("binance", "bybit", "okx", "hyperliquid", "deribit")
KINDS = ("candle", "funding", "oi", "liquidation", "book")
# Maximum source age for LIVE, then maximum age for DELAYED.
AGES = {
    "funding": (120000, 600000),
    "oi": (120000, 600000),
    "book": (5000, 30000),
    "liquidation": (60000, 300000),
}


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False, frozen=True)


class Event(Strict):
    venue: Venue
    timeframe: Timeframe | None = None
    asset: str = Field(pattern=r"^[A-Z0-9]{1,18}$")
    kind: Literal["candle", "funding", "oi", "liquidation", "book"]
    event_ms: int = Field(gt=0, le=4102444800000)
    received_ms: int = Field(gt=0, le=4102444800000)
    values: dict[str, float]
    source_id: str = Field(min_length=1, max_length=120)

    @model_validator(mode="after")
    def consistent(self):
        if self.received_ms < self.event_ms:
            raise ValueError("receipt before event or candle close")
        v = self.values
        fields = {
            "candle": {"open", "high", "low", "close", "volume_base"},
            "oi": {"oi_quote"},
            "funding": {"rate", "interval_h"},
            "book": {"bid", "ask", "bid_base", "ask_base"},
            "liquidation": {"price", "size_quote", "side"},
        }
        if set(v) != fields[self.kind] or any(abs(x) > 1e25 for x in v.values()):
            raise ValueError("unknown fields or units")
        for k, x in v.items():
            if k in ("rate", "side"):
                continue
            if x < 0 or (k not in ("volume_base", "oi_quote") and x < 1e-15):
                raise ValueError("invalid quantity")
        if self.kind != "candle" and self.timeframe is not None:
            raise ValueError("timeframes only apply to candles")
        if self.kind == "candle" and (
            self.event_ms % INTERVAL_MS[self.timeframe or "1h"]
            or not v["low"] <= min(v["open"], v["close"]) <= max(v["open"], v["close"]) <= v["high"]
        ):
            raise ValueError("invalid candle or interval boundary")
        if self.kind == "book" and v["bid"] >= v["ask"]:
            raise ValueError("crossed book")
        if self.kind == "funding" and (abs(v["rate"]) > 1 or not 0.1 <= v["interval_h"] <= 24):
            raise ValueError("invalid funding")
        if self.kind == "liquidation" and v["side"] not in (-1, 1):
            raise ValueError("side is liquidated position sign")
        return self

    def canonical(self):
        adapter = ExchangeAdapter(self.venue, self.asset, self.timeframe or "1h")
        return NormalizedObservation(
            self.venue,
            self.venue,
            adapter.instrument,
            self.kind,
            datetime.fromtimestamp(self.event_ms / 1000, UTC),
            datetime.fromtimestamp(self.received_ms / 1000, UTC),
            self.values.copy(),
            raw_reference=self.source_id,
        )


def license_mode():
    mode = os.getenv("DATA_LICENSE_MODE", "OFF")
    return mode if mode in ("INTERNAL", "DELAYED") else "OFF"


def freshness(kind, event_ms, as_of_ms, mode, timeframe: Timeframe = "1h"):
    age = as_of_ms - event_ms
    if kind == "candle":
        live = INTERVAL_MS[timeframe]
        stale = 2 * live
    else:
        live, stale = AGES[kind]
    if mode not in ("INTERNAL", "DELAYED") or age < 0:
        return "UNAVAILABLE"
    if age >= stale:
        return "STALE"
    return "LIVE" if mode == "INTERNAL" and age < live else "DELAYED"


def number(value):
    if isinstance(value, bool) or not isinstance(value, (float, int, str)) or not math.isfinite(float(value)):
        raise ValueError("expected finite numeric exchange field")
    return float(value)


@dataclass(frozen=True)
class ExchangeAdapter:
    venue: str
    asset: str
    timeframe: Timeframe = "1h"

    def __post_init__(self):
        if self.timeframe not in INTERVAL_MS:
            raise ValueError("unsupported timeframe")
        if self.venue not in VENUES or not re.fullmatch("[A-Z0-9]{1,18}", self.asset):
            raise ValueError("unsupported venue or asset")
        if self.venue == "deribit" and self.asset not in ("BTC", "ETH"):
            raise ValueError("only inverse BTC/ETH perpetual supported")

    @property
    def symbol(self):
        suffix = {"okx": "-USDT-SWAP", "deribit": "-PERPETUAL", "hyperliquid": ""}
        return self.asset + suffix.get(self.venue, "USDT")

    @property
    def instrument(self):
        inverse = self.venue == "deribit"
        quote = "USD" if self.venue in ("hyperliquid", "deribit") else "USDT"
        return InstrumentRegistry().resolve(
            venue=self.venue,
            provider_symbol=self.symbol,
            quote_currency=quote,
            market_type=MarketType.PERPETUAL,
            contract_type=ContractType.INVERSE if inverse else ContractType.LINEAR,
        )

    def event(self, kind, ts, receipt, values, source=None):
        if not str(ts).isdigit():
            raise ValueError("missing timestamp")
        return Event(
            venue=self.venue,
            asset=self.asset,
            kind=kind,
            timeframe=self.timeframe if kind == "candle" else None,
            event_ms=int(ts),
            received_ms=receipt,
            values={k: number(v) for k, v in values.items()},
            source_id=source
            or (
                f"{self.symbol}:{kind}:{self.timeframe}:{ts}"
                if kind == "candle" and self.timeframe != "1h"
                else f"{self.symbol}:{kind}:{ts}"
            ),
        )

    @property
    def native_timeframe(self) -> Timeframe:
        # Deribit rejects resolution=240. Use four complete hourly observations.
        return "1h" if self.venue == "deribit" and self.timeframe == "4h" else self.timeframe

    def _four_hour_bars(self, rows):
        by_end = {}
        for bar in rows:
            if bar.event_ms in by_end:
                raise ValueError("duplicate hourly component")
            by_end[bar.event_ms] = bar
        result = []
        for end in sorted(by_end):
            if end % (4 * HOUR):
                continue
            keys = [end - i * HOUR for i in (3, 2, 1, 0)]
            if not all(k in by_end for k in keys):
                continue
            parts = [by_end[k] for k in keys]
            result.append(
                self.event(
                    "candle",
                    end,
                    max(r.received_ms for r in parts),
                    {
                        "open": parts[0].values["open"],
                        "close": parts[-1].values["close"],
                        "high": max(r.values["high"] for r in parts),
                        "low": min(r.values["low"] for r in parts),
                        "volume_base": math.fsum(r.values["volume_base"] for r in parts),
                    },
                    source=f"{self.symbol}:4x1h:{end}",
                )
            )
        return result

    def candles(self, payload, receipt):
        """Decode the response for this instrument and native interval."""
        if self.native_timeframe != self.timeframe:
            native = ExchangeAdapter(self.venue, self.asset, self.native_timeframe)
            return self._four_hour_bars(native.candles(payload, receipt))
        v = self.venue
        interval = INTERVAL_MS[self.timeframe]
        if v == "binance":
            rows = payload
        elif v == "bybit":
            result = payload["result"]
            if result["symbol"] != self.symbol or result["category"] != "linear":
                raise ValueError("wrong Bybit instrument")
            rows = result["list"]
        elif v == "okx":
            rows = payload["data"]
        elif v == "hyperliquid":
            rows = []
            for x in payload:
                if x["s"] != self.symbol or x["i"] != self.timeframe or x["T"] + 1 != x["t"] + interval:
                    raise ValueError("wrong Hyperliquid instrument or interval")
                rows.append([x[k] for k in ("t", "o", "h", "l", "c", "v")])
        else:
            data = payload["result"]
            if data["status"] == "no_data":
                return []
            if data["status"] != "ok":
                raise ValueError("chart unavailable")
            rows = zip(*(data[k] for k in ("ticks", "open", "high", "low", "close", "volume")), strict=True)
        out = []
        for row in rows:
            if not str(row[0]).isdigit():
                raise ValueError("invalid candle time")
            end = int(row[0]) + interval
            if end > receipt:
                continue
            if v == "binance" and int(row[6]) + 1 != end:
                raise ValueError("wrong interval")
            if v == "okx" and row[8] != "1":
                continue
            out.append(
                self.event(
                    "candle",
                    end,
                    receipt,
                    {
                        "open": row[1],
                        "high": row[2],
                        "low": row[3],
                        "close": row[4],
                        "volume_base": row[6 if v == "okx" else 5],
                    },
                )
            )
        return sorted(out, key=lambda e: e.event_ms)

    def liquidation(self, row, receipt, *, contract_base=None):
        """One native record. No inference from ordinary trades or missing streams."""
        match self.venue:
            case "binance":
                r = row["o"]
                symbol, t, p, q, side = r["s"], r["T"], r["ap"], r["z"], {"SELL": 1, "BUY": -1}[r["S"]]
            case "bybit":
                symbol, t, p, q, side = (
                    row["s"],
                    row["T"],
                    row["p"],
                    row["v"],
                    {"Buy": 1, "Sell": -1}[row["S"]],
                )
            case "okx":
                r = row["detail"]
                symbol, t, p = row["instId"], r["ts"], r["bkPx"]
                q = number(r["sz"]) * number(contract_base)
                side = {"long": 1, "short": -1}[r["posSide"]]
            case "deribit":
                if row["liquidation"] not in ("M", "T"):
                    raise ValueError("ambiguous liquidation")
                symbol, t, p = row["instrument_name"], row["timestamp"], row["price"]
                side = {"buy": 1, "sell": -1}[row["direction"]] * (1 if row["liquidation"] == "M" else -1)
                q = None
            case "hyperliquid":
                # A liquidation-tagged fill, not an untagged public trade.
                if row["liquidation"]["liquidatedUser"] != row["user"]:
                    raise ValueError("wrong fill owner")
                symbol, t, p, q = row["coin"], row["time"], row["px"], row["sz"]
                side = {"A": 1, "B": -1}[row["side"]]
        if symbol != self.symbol:
            raise ValueError("symbol mismatch")
        amount = number(row["amount"]) if q is None else number(p) * number(q)
        fingerprint = sha256(
            json.dumps(row, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
        ).hexdigest()
        return self.event(
            "liquidation",
            t,
            receipt,
            {"price": p, "size_quote": amount, "side": side},
            source=f"{self.symbol}:liq:{fingerprint}",
        )
