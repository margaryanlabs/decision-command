"""Versioned market data for BTC/ETH Spot and USD-M research."""
from __future__ import annotations

import csv
import hashlib
import io
import json
import re
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import httpx

INTERVALS = {"15m": 900_000, "1h": 3_600_000, "4h": 14_400_000}
SYMBOLS = {"BTCUSDT", "ETHUSDT"}
MARKETS = {"spot", "usdm"}
MAX_ARCHIVE_BYTES = 32 * 1024 * 1024
BINANCE_PUBLIC_DATA = "https://data.binance.vision/data"


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def canonical(value: object) -> bytes:
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()


def close_return_pct(start_close: float, end_close: float) -> float:
    return 100 * (end_close / start_close - 1)


def instrument(symbol: str, market: str, interval: str) -> None:
    if symbol not in SYMBOLS or market not in MARKETS or interval not in INTERVALS:
        raise ValueError("unsupported Binance instrument")


def _number(value, *, positive=False):
    import math
    parsed = float(value)
    if not math.isfinite(parsed) or (positive and parsed <= 0):
        raise ValueError("invalid market number")
    return parsed


def _millis(value):
    value = int(value)
    if 1_000_000_000_000_000 <= value < 10_000_000_000_000_000:
        return value // 1000
    if not 1_000_000_000_000 <= value < 10_000_000_000_000:
        raise ValueError("unsupported timestamp")
    return value


def normalize_klines(raw, interval: str):
    step = INTERVALS[interval]
    result = {}
    for row in raw:
        if str(row[0]).lower() in {"open_time", "open time"}:
            continue
        start, close_time = _millis(row[0]), _millis(row[6])
        prices = tuple(_number(row[index], positive=True) for index in range(1, 5))
        opening, high, low, closing = prices
        volume = _number(row[5])
        if start % step or close_time != start + step - 1 or volume < 0 or low > min(opening, closing) or high < max(opening, closing):
            raise ValueError("invalid Binance kline")
        # A completed candle becomes available at the next interval boundary.
        normalized = (start, start + step, *prices, volume)
        if start in result and result[start] != normalized:
            raise ValueError("conflicting duplicate bar")
        result[start] = normalized
    bars = [result[key] for key in sorted(result)]
    if len(bars) < 2 or any(a[1] != b[0] for a, b in zip(bars, bars[1:])):
        raise ValueError("market data is truncated or has gaps")
    return bars


def normalize_funding(raw, bars, market: str, *, expected_step_ms: int | None = None):
    if market == "spot":
        if raw:
            raise ValueError("Spot has no funding settlements")
        return []
    if expected_step_ms not in {3_600_000, 14_400_000, 28_800_000}:
        raise ValueError("declare the verified funding schedule")
    start, end = bars[0][0], bars[-1][1]
    result = {}
    for row in raw:
        stamp = _millis(row["fundingTime"])
        boundary = ((stamp + expected_step_ms // 2) // expected_step_ms) * expected_step_ms
        if abs(stamp - boundary) > 30_000:
            raise ValueError("funding data contradicts its declared schedule")
        item = (boundary, _number(row["fundingRate"]), _number(row["markPrice"], positive=True))
        if boundary in result and result[boundary] != item:
            raise ValueError("conflicting funding settlement")
        if start <= boundary < end:
            result[boundary] = item
    expected = range(((start + expected_step_ms - 1) // expected_step_ms) * expected_step_ms, end, expected_step_ms)
    if sorted(result) != list(expected):
        raise ValueError("incomplete perpetual funding coverage")
    return [result[key] for key in sorted(result)]


def _fetch_bytes(client, url, limit):
    buf = io.BytesIO()
    with client.stream("GET", url) as response:
        response.raise_for_status()
        for chunk in response.iter_bytes():
            if buf.tell() + len(chunk) > limit:
                raise ValueError("provider payload exceeds bound")
            buf.write(chunk)
    return buf.getvalue()


def fetch_binance_months(client: httpx.Client, *, symbol: str, market: str, interval: str, months: list[str]):
    instrument(symbol, market, interval)
    if not 1 <= len(months) <= 36 or sorted(set(months)) != months:
        raise ValueError("declare 1–36 sorted unique months")
    group = "spot" if market == "spot" else "futures/um"
    rows, sources = [], []
    for month in months:
        if not re.fullmatch(r"20\d{2}-(0[1-9]|1[0-2])", month) or month >= date.today().strftime("%Y-%m"):
            raise ValueError("only closed UTC archive months are accepted")
        name = f"{symbol}-{interval}-{month}.zip"
        url = f"{BINANCE_PUBLIC_DATA}/{group}/monthly/klines/{symbol}/{interval}/{name}"
        content = _fetch_bytes(client, url, MAX_ARCHIVE_BYTES)
        checksum = _fetch_bytes(client, url + ".CHECKSUM", 512).decode("ascii").split()
        if len(checksum) < 2 or checksum[0].lower() != digest(content) or checksum[1].lstrip("*") != name:
            raise ValueError("Binance archive checksum mismatch")
        with ZipFile(io.BytesIO(content)) as archive:
            entries = archive.infolist()
            if len(entries) != 1 or entries[0].filename != name.removesuffix(".zip")+".csv" or entries[0].file_size > MAX_ARCHIVE_BYTES:
                raise ValueError("unexpected archive contents")
            with archive.open(entries[0]) as handle:
                rows.extend(csv.reader(io.TextIOWrapper(handle, encoding="utf-8")))
        sources.append({"url": url, "sha256": digest(content)})
    return rows, sources


def fetch_binance_funding(client: httpx.Client, *, symbol: str, start_ms: int, stop_ms: int):
    if symbol not in SYMBOLS or not 0 < stop_ms-start_ms <= 3*366*86_400_000:
        raise ValueError("funding range exceeds approved coverage")
    url = "https://fapi.binance.com/fapi/v1/fundingRate"
    results, sources = [], []
    # Allow timestamp jitter around the expected last settlement.
    cursor = start_ms-30_000
    last = stop_ms+30_000
    while cursor < last:
        end = min(last,cursor+30*86_400_000)
        response = client.get(url,params={"symbol":symbol,"startTime":cursor,"endTime":end,"limit":1000})
        response.raise_for_status()
        rows=response.json()
        if not isinstance(rows,list) or len(rows)>=1000:
            raise ValueError("invalid or truncated funding response")
        for row in rows:
            ts=int(row["fundingTime"])
            if not isinstance(row,dict) or row.get("symbol")!=symbol or not cursor <= ts <= end:
                raise ValueError("funding response is out of scope")
        results.extend(rows)
        sources.append({"url":url,"symbol":symbol,"start_ms":cursor,"end_ms":end,"sha256":digest(response.content)})
        cursor=end+1
    return results, sources


def make_snapshot(*, symbol, market, interval, klines, funding, sources, funding_step_ms=None):
    import duckdb
    instrument(symbol, market, interval)
    bars = normalize_klines(klines, interval)
    settled = normalize_funding(funding, bars, market, expected_step_ms=funding_step_ms)
    if not sources:
        raise ValueError("snapshot must have provenance")
    with TemporaryDirectory() as temp, duckdb.connect() as engine:
        engine.execute("SET threads = 1")
        engine.execute("CREATE TABLE bars(open_ms BIGINT, available_ms BIGINT, open DOUBLE, high DOUBLE, low DOUBLE, close DOUBLE, volume DOUBLE)")
        engine.executemany("INSERT INTO bars VALUES (?,?,?,?,?,?,?)", bars)
        engine.execute("CREATE TABLE funding(settlement_ms BIGINT, rate DOUBLE, mark DOUBLE)")
        if settled:
            engine.executemany("INSERT INTO funding VALUES (?,?,?)", settled)
        files = {}
        for name in ("bars", "funding"):
            path = str(Path(temp) / f"{name}.parquet")
            engine.execute(f"COPY {name} TO ? (FORMAT PARQUET, COMPRESSION ZSTD)", [path])
            files[name] = Path(path).read_bytes()
    manifest = {
        "version": 1, "venue": "binance", "symbol": symbol, "market": market, "interval": interval,
        "start_ms": bars[0][0], "end_ms": bars[-1][1], "bars": len(bars), "settlements": len(settled),
        "funding_step_ms": funding_step_ms, "sources": sources,
        "objects": {key: digest(value) for key, value in files.items()},
    }
    return {**manifest, "id": digest(canonical(manifest))}, files


def read_snapshot(files):
    import duckdb
    with TemporaryDirectory() as temp, duckdb.connect() as engine:
        def query(name, order):
            path = Path(temp) / f"{name}.parquet"
            path.write_bytes(files[name])
            return engine.execute(f"SELECT * FROM read_parquet(?) ORDER BY {order}", [str(path)]).fetchall()
        return query("bars", "open_ms"), query("funding", "settlement_ms")
