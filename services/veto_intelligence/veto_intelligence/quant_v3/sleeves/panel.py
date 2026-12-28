"""One verified hourly panel for both engines. Research and receipt clocks stay separate."""

import hashlib
import itertools
import json
import math
import re
from dataclasses import dataclass
from typing import Literal

import numpy as np
from pydantic import Field, model_validator

from ..exchange import HOUR, Strict
from ..feeds import clock
from ..history import History, require_internal

CARRY = ("BTC", "ETH", "SOL", "BNB", "XRP", "DOGE")
UNIVERSE = (
    "AAVE",
    "ADA",
    "APT",
    "ARB",
    "ATOM",
    "AVAX",
    "BCH",
    "BNB",
    "BTC",
    "CRV",
    "DOGE",
    "DOT",
    "ENA",
    "ETC",
    "ETH",
    "FIL",
    "GALA",
    "HBAR",
    "ICP",
    "INJ",
    "LDO",
    "LINK",
    "LTC",
    "NEAR",
    "ONDO",
    "OP",
    "PENDLE",
    "PEPE",
    "RUNE",
    "SEI",
    "SHIB",
    "SOL",
    "STX",
    "SUI",
    "TIA",
    "TON",
    "TRX",
    "UNI",
    "WIF",
    "XRP",
)
TON_SETTLING = 1782205200000
LAG = 60_000
Mode = Literal["ARCHIVE_MODEL", "RECEIPT"]


class Funding(Strict):
    ts: int = Field(gt=0)
    rate: float = Field(ge=-1, le=1)
    mark: float = Field(gt=0)


class Quote(Strict):
    close: float = Field(gt=0)
    volume: float = Field(gt=0)
    spot: float | None = Field(default=None, gt=0)
    settlement: Funding | None = None


def cadence(sym):
    return 4 if sym in ("TON", "WIF", "TIA", "ONDO", "ENA") else 8


class MarketInputs(Strict):
    """Historical seeds can arrive late and are never themselves decision hours."""

    end: int = Field(gt=0, le=4102444800000)
    available: int
    btc_dvol: float | None = Field(default=None, gt=10)
    eth_dvol: float | None = Field(default=None, gt=10)
    quotes: dict[str, Quote]

    @model_validator(mode="after")
    def validate_inputs(self):
        if self.end % HOUR or self.available < self.end:
            raise ValueError("unclosed or stale hour")
        required = set(UNIVERSE)
        if self.end >= TON_SETTLING:
            required.remove("TON")
        if set(self.quotes) != required:
            raise ValueError("incomplete hourly universe")
        for sym, q in self.quotes.items():
            if sym in CARRY and q.spot is None:
                raise ValueError("missing hedge")
            f = q.settlement
            if f and not (self.end <= f.ts < self.end + HOUR and f.ts <= self.available):
                raise ValueError("settlement outside decision clock")
        return self


class Hour(MarketInputs):
    @model_validator(mode="after")
    def timely(self):
        if self.available >= self.end + HOUR:
            raise ValueError("unclosed or stale hour")
        return self


def encode(row):
    return json.dumps(row.model_dump(), sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(data):
    return hashlib.sha256(data.encode()).hexdigest()


def fingerprint(mode, hashes):
    return digest("veto.sleeve.hours.v1/" + mode + "/" + "".join(hashes))


def contiguous(rows):
    if not 170 <= len(rows) <= 10000 or any(b.end != a.end + HOUR for a, b in itertools.pairwise(rows)):
        raise ValueError("missing, duplicate or unordered hour")
    if set(rows[0].quotes) != set(rows[-1].quotes):
        raise ValueError("split at contract settlement before replay")


async def append_panel(history: History, rows: list[Hour], *, mode: Mode):
    require_internal()
    contiguous(rows)
    if not all(isinstance(h, Hour) for h in rows):
        raise ValueError("seed cannot enter replay")
    now = clock()
    if mode not in ("ARCHIVE_MODEL", "RECEIPT") or rows[-1].available > now:
        raise ValueError("invalid panel clock")
    if mode == "ARCHIVE_MODEL" and any(h.available != h.end + LAG for h in rows):
        raise ValueError("archive clock mismatch")
    payloads = [encode(h) for h in rows]
    hashes = list(map(digest, payloads))
    key = fingerprint(mode, hashes)
    for i in range(0, len(rows), 250):
        await history.sink._insert(
            "quant_sleeve_hours",
            [
                {
                    "dataset": key,
                    "end_ms": h.end,
                    "available_ms": h.available,
                    "received_ms": now if mode == "ARCHIVE_MODEL" else h.available,
                    "clock_mode": mode,
                    "payload": payloads[j],
                    "row_digest": hashes[j],
                }
                for j, h in enumerate(rows[i : i + 250], i)
            ],
        )
    return key


SQL = """
SELECT end_ms, available_ms, min(received_ms) AS received, payload, row_digest
FROM quant_sleeve_hours
WHERE dataset={dataset:String} AND clock_mode={mode:String}
  AND available_ms <= {cutoff:Int64} AND end_ms <= {cutoff:Int64}
  AND (clock_mode='ARCHIVE_MODEL' OR received_ms <= {cutoff:Int64})
GROUP BY end_ms, available_ms, payload, row_digest ORDER BY end_ms LIMIT 10001
FORMAT JSONEachRow
"""


async def read_panel(history: History, dataset: str, cutoff: int, *, mode: Mode = "RECEIPT"):
    """Require a complete immutable dataset at the run cutoff. Never truncate the cohort."""
    require_internal()
    if (
        not re.fullmatch("[0-9a-f]{64}", dataset)
        or mode not in ("ARCHIVE_MODEL", "RECEIPT")
        or not 0 < cutoff <= clock()
    ):
        raise ValueError("invalid panel request")
    sink = history.sink
    if sink.client is None:
        raise RuntimeError("history offline")
    res = await sink.client.post(
        sink.endpoint,
        params={
            "database": sink.database,
            "query": SQL,
            "param_dataset": dataset,
            "param_cutoff": cutoff,
            "param_mode": mode,
        },
    )
    res.raise_for_status()
    rows, hashes = [], []
    for line in res.text.splitlines():
        d = json.loads(line)
        h = Hour.model_validate_json(d["payload"])
        if (int(d["end_ms"]), int(d["available_ms"])) != (h.end, h.available) or h.available > cutoff:
            raise ValueError("invalid archive clock")
        if mode == "RECEIPT" and int(d["received"]) != h.available:
            raise ValueError("late observation")
        if mode == "ARCHIVE_MODEL" and (h.available != h.end + LAG or int(d["received"]) < h.available):
            raise ValueError("invalid modeled availability")
        hashes.append(digest(d["payload"]))
        if hashes[-1] != d["row_digest"]:
            raise ValueError("corrupt observation")
        rows.append(h)
    contiguous(rows)
    if dataset != fingerprint(mode, hashes):
        raise ValueError("incomplete or revised dataset")
    if mode == "RECEIPT":
        await verify_closes(history, rows)
    return rows


@dataclass(frozen=True, slots=True)
class Features:
    r48: float
    r168: float
    rv: float
    fund72: float
    carry_bps: float
    avg_volume: float


@dataclass(frozen=True, slots=True)
class Frame:
    hour: Hour
    inputs: dict[str, Features]


def features(rows: list[MarketInputs], start: int, *, pending=False):
    """Vectorize trailing features. No centered windows, forward fill of prices or fitted constants."""
    contiguous(rows)
    if not 168 <= start < len(rows) - (0 if pending else 1):
        raise ValueError("insufficient warmup or outcome")
    if not all(isinstance(h, Hour) for h in rows[start:]) or any(
        h.available > rows[start].available for h in rows[:start]
    ):
        raise ValueError("late warmup or invalid decision hour")
    frames = [Frame(h, {}) for h in rows[start:]]
    for sym in sorted(rows[0].quotes):
        quotes = [r.quotes[sym] for r in rows]
        close = np.array([q.close for q in quotes])
        vol = np.array([q.volume for q in quotes])
        cash = np.zeros(len(rows))
        rates = np.full(len(rows), np.nan)
        last = None
        for i, q in enumerate(quotes):
            # Settlement cadence for the pinned cohorts. Never infer a zero from an absent payment.
            if i >= start - 72 and (rows[i].end // HOUR % cadence(sym) == 0) != (q.settlement is not None):
                raise ValueError(f"missing or off-schedule funding {sym}")
            if q.settlement is not None:
                cash[i] = q.settlement.rate
                if last is not None:
                    interval = i - last
                    if interval not in (1, 2, 4, 8):
                        raise ValueError(f"funding gap {sym}")
                    rates[i] = cash[i] * 8 / interval
                last = i
            elif last is not None:
                if i - last >= 8:
                    raise ValueError(f"stale funding {sym}")
                rates[i] = rates[i - 1]
            if i >= start - 23 and not math.isfinite(rates[i]):
                raise ValueError(f"missing funding {sym}")
        rolling = np.lib.stride_tricks.sliding_window_view
        rv = np.sqrt(np.mean(rolling(np.diff(np.log(close)) ** 2, 168), axis=1) * 8760) * 100
        # The D06 offline runner explicitly includes both endpoints (t-72 through t).
        funding = rolling(cash, 73).sum(axis=1)
        carry = rolling(rates, 24).mean(axis=1) * 10000
        volume = rolling(vol, 24).mean(axis=1)
        for i, frame in enumerate(frames, start):
            frame.inputs[sym] = Features(
                math.log(close[i] / close[i - 48]),
                math.log(close[i] / close[i - 168]),
                float(rv[i - 168]),
                float(funding[i - 72]),
                float(carry[i - 23]),
                float(volume[i - 23]),
            )
    return frames


# The recorder already holds the authoritative perpetual closes. Match each
# version at the decision clock, not the latest version at the end of the run.
OBSERVED_SQL = """
SELECT instrument_id, toUnixTimestamp64Milli(provider_ts) AS bar_ms,
       toUnixTimestamp64Milli(ingestion_ts) AS receipt, values_json, sequence_id
FROM normalized_observations
WHERE provider='binance' AND venue='binance'
  AND schema_version={schema:String} AND observation_type='quant.candle.1h'
  AND provider_ts BETWEEN fromUnixTimestamp64Milli({first:Int64}) AND fromUnixTimestamp64Milli({last:Int64})
  AND ingestion_ts <= fromUnixTimestamp64Milli({cutoff:Int64})
ORDER BY bar_ms, instrument_id, receipt DESC
FORMAT JSONEachRow
"""


async def verify_closes(history: History, rows: list[Hour]):
    from ..exchange import ExchangeAdapter
    from ..history import SCHEMA

    require_internal()
    sink = history.sink
    if sink.client is None:
        raise RuntimeError("history offline")
    instruments = {
        ExchangeAdapter("binance", ("1000" if s in ("SHIB", "PEPE") else "") + s).instrument.canonical_id: s
        for s in rows[0].quotes
    }
    index = {row.end: row for row in rows}
    observed = {}
    response = await sink.client.post(
        sink.endpoint,
        params={
            "query": OBSERVED_SQL,
            "database": sink.database,
            "param_first": rows[0].end,
            "param_last": rows[-1].end,
            "param_cutoff": rows[-1].available,
            "param_schema": SCHEMA,
        },
    )
    response.raise_for_status()
    for line in response.text.splitlines():
        record = json.loads(line)
        sym = instruments.get(record["instrument_id"])
        if not sym:
            continue
        t = int(record["bar_ms"])
        row = index[t]
        receipt = int(record["receipt"])
        if receipt > row.available:
            continue
        if receipt < t:
            raise ValueError("receipt before close")
        key = (t, sym)
        prior = observed.get(key)
        revision = (receipt, record["sequence_id"], record["values_json"])
        if prior:
            if prior[0] == receipt and prior != revision:
                raise ValueError("ambiguous recorded close")
            continue
        if json.loads(record["values_json"])["close"] != row.quotes[sym].close:
            raise ValueError("panel contradicts the shared journal")
        observed[key] = revision
    if len(observed) != len(rows) * len(instruments):
        raise ValueError("recorded closes unavailable at decision time")
