"""Read-only ATLAS context. Only server-observed receipts can enter the registry."""

import asyncio
import os
import re
from collections import deque
from dataclasses import dataclass
from datetime import UTC, datetime
from threading import Lock

import httpx

from ..provider_registry import ProviderRegistry
from .exchange import HOUR, license_mode, number
from .feeds import clock

DAY = 24 * HOUR
MINUTE = 60_000
DEFINITIONS = ProviderRegistry()


def timestamp(text, fmt):
    return int(datetime.strptime(text, fmt).replace(tzinfo=UTC).timestamp() * 1000)


def month_end(year, month):
    if not 1 <= month <= 12:
        raise ValueError("invalid reference month")
    return int(datetime(year + int(month == 12), month % 12 + 1, 1, tzinfo=UTC).timestamp() * 1000)


def positive(value):
    value = number(value)
    if value <= 0:
        raise ValueError("invalid level")
    return value


def latest(points, received):
    seen = {}
    for period, value in points:
        if not 0 < period <= received or (period in seen and seen[period] != value):
            raise ValueError("ambiguous or future period")
        seen[period] = value
    if not seen:
        raise ValueError("missing observation")
    t = max(seen)
    return t, seen[t]


class TwelveDataAdapter:
    provider, series, unit = "twelve_data", "EUR/USD", "USD_PER_EUR"
    ages = (2 * MINUTE, 15 * MINUTE)

    @staticmethod
    def request(key, now):
        return httpx.Request(
            "GET",
            "https://api.twelvedata.com/time_series",
            params={"symbol": "EUR/USD", "interval": "1min", "timezone": "UTC", "outputsize": 3},
            headers={"Authorization": f"apikey {key}"},
        )

    @staticmethod
    def parse(body, received):
        meta = body["meta"]
        if body["status"] != "ok" or meta["symbol"] != "EUR/USD" or meta["interval"] != "1min":
            raise ValueError("wrong instrument")
        points = []
        for row in body["values"]:
            opened = timestamp(row["datetime"], "%Y-%m-%d %H:%M:%S")
            if opened % MINUTE or opened > received:
                raise ValueError("invalid bar")
            if opened + MINUTE <= received:
                points.append((opened + MINUTE, positive(row["close"])))
        return latest(points, received)


class FredAdapter:
    provider, series, unit = "fred", "DGS10", "PERCENT"
    ages = (4 * DAY, 8 * DAY)

    @staticmethod
    def request(key, now):
        return httpx.Request(
            "GET",
            "https://api.stlouisfed.org/fred/series/observations",
            params={
                "series_id": "DGS10",
                "file_type": "json",
                "sort_order": "desc",
                "limit": 10,
                "api_key": key,
            },
        )

    @staticmethod
    def parse(body, received):
        points = []
        for row in body["observations"]:
            if row["value"] == ".":
                continue
            if timestamp(row["realtime_start"], "%Y-%m-%d") > received:
                raise ValueError("future vintage")
            points.append((timestamp(row["date"], "%Y-%m-%d"), number(row["value"])))
        return latest(points, received)


class BeaAdapter:
    provider, series, unit = "bea", "NIPA.T10105.1", "USD_SAAR"
    ages = (125 * DAY, 165 * DAY)

    @staticmethod
    def request(key, now):
        year = datetime.fromtimestamp(now / 1000, UTC).year
        return httpx.Request(
            "GET",
            "https://apps.bea.gov/api/data/",
            params={
                "UserID": key,
                "method": "GetData",
                "DataSetName": "NIPA",
                "TableName": "T10105",
                "Frequency": "Q",
                "Year": f"{year - 1},{year}",
                "ResultFormat": "JSON",
            },
        )

    @staticmethod
    def parse(body, received):
        points = []
        for row in body["BEAAPI"]["Results"]["Data"]:
            if str(row["LineNumber"]) != "1":
                continue
            period = re.fullmatch(r"(\d{4})Q([1-4])", row["TimePeriod"])
            if not period or row["TableName"] != "T10105" or str(row["UNIT_MULT"]) != "6":
                raise ValueError("wrong NIPA series or units")
            amount = row["DataValue"]
            if isinstance(amount, str):
                if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?", amount):
                    raise ValueError("invalid GDP")
                amount = amount.replace(",", "")
            end = month_end(int(period[1]), int(period[2]) * 3)
            points.append((end, positive(amount) * 1_000_000))
        return latest(points, received)


class BlsAdapter:
    provider, series, unit = "bls", "CUSR0000SA0", "CPI_U_SA_INDEX"
    ages = (45 * DAY, 65 * DAY)

    @staticmethod
    def request(key, now):
        # BLS v2 uses POST to query a set of time series. This is a data read.
        return httpx.Request(
            "POST",
            "https://api.bls.gov/publicAPI/v2/timeseries/data/",
            json={"seriesid": ["CUSR0000SA0"], "registrationkey": key},
        )

    @staticmethod
    def parse(body, received):
        (series,) = body["Results"]["series"]
        if body["status"] != "REQUEST_SUCCEEDED" or series["seriesID"] != "CUSR0000SA0":
            raise ValueError("wrong CPI series")
        points = []
        for row in series["data"]:
            if row["period"] == "M13":
                continue
            part = re.fullmatch(r"M(0[1-9]|1[0-2])", row["period"])
            if not part:
                raise ValueError("invalid CPI month")
            points.append((month_end(int(row["year"]), int(part[1])), positive(row["value"])))
        return latest(points, received)


ADAPTERS = (TwelveDataAdapter, FredAdapter, BeaAdapter, BlsAdapter)


@dataclass(frozen=True, slots=True)
class Receipt:
    received_ms: int
    period_ms: int | None = None
    value: float | None = None
    error: str | None = None


async def observe(adapter, transport, now):
    started = now()
    (env,) = DEFINITIONS.get(adapter.provider).required_env
    key = os.getenv(env, "").strip()
    if not key:
        return Receipt(started, error="MISSING_KEY")
    try:
        # Use the transport directly. Client INFO logging would expose FRED/BEA query keys.
        request = adapter.request(key, started)
        request.extensions["timeout"] = httpx.Timeout(6).as_dict()
        async with asyncio.timeout(10):
            response = await transport.handle_async_request(request)
            try:
                if response.status_code != 200:
                    return Receipt(now(), error=f"HTTP_{response.status_code}")
                await response.aread()
                body = response.json()
                received = now()
            finally:
                await response.aclose()
        if received < started:
            raise ValueError("reversed clock")
        # An FX minute that closes in flight may still be a partial candle.
        period, value = adapter.parse(body, started if adapter is TwelveDataAdapter else received)
        return Receipt(received, period, number(value))
    except (TimeoutError, httpx.HTTPError, OSError):
        return Receipt(now(), error="TRANSPORT_ERROR")
    except (LookupError, TypeError, ValueError, ArithmeticError, AttributeError):
        return Receipt(now(), error="INVALID_RESPONSE")


class DataProviderRegistry:
    """Bounded per-process receipt history. No backfill and no network on historical reads."""

    def __init__(self):
        self._history = {a.provider: deque(maxlen=512) for a in ADAPTERS}
        self._mutex = Lock()

    async def refresh(self, transport, *, now=clock):
        if license_mode() != "INTERNAL":
            raise ValueError("macro polling disabled")
        responses = await asyncio.gather(*(observe(a, transport, now) for a in ADAPTERS))
        with self._mutex:
            for a, r in zip(ADAPTERS, responses, strict=True):
                self._history[a.provider].append(r)

    def snapshot(self, as_of_ms):
        mode = license_mode()
        cutoff = as_of_ms - (MINUTE if mode == "DELAYED" else 0)
        result = []
        with self._mutex:
            for adapter in ADAPTERS:
                events = self._history[adapter.provider]
                row = {
                    "provider": adapter.provider,
                    "series": adapter.series,
                    "unit": adapter.unit,
                    "status": "UNAVAILABLE",
                    "received_ms": None,
                    "period_ms": None,
                    "value": None,
                }
                result.append(row)
                if mode == "OFF":
                    row["reason"] = "LICENSE_OFF"
                    continue
                stamp = max((e.received_ms for e in events if e.received_ms <= cutoff), default=None)
                if stamp is None:
                    row["reason"] = "NO_RECEIPT"
                    continue
                row["received_ms"] = stamp
                versions = {e for e in events if e.received_ms == stamp}
                if len(versions) != 1:
                    row["reason"] = "AMBIGUOUS_RECEIPT"
                    continue
                event = versions.pop()
                if event.error:
                    row["reason"] = event.error
                    continue
                row["period_ms"] = event.period_ms
                age = as_of_ms - event.period_ms
                live, stale = adapter.ages
                if age >= stale:
                    row["status"] = "STALE"
                    continue
                row["status"] = "LIVE" if mode == "INTERNAL" and age < live else "DELAYED"
                row["value"] = event.value
        return result
