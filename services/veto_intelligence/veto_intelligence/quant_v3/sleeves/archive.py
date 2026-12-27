"""Optional read-only recovery of the two 2026 audit windows from public sources."""

import csv
import io
import itertools
import json
import zipfile
from datetime import UTC, datetime
from pathlib import Path

import httpx

from ..exchange import HOUR
from ..history import require_internal
from .panel import CARRY, LAG, TON_SETTLING, UNIVERSE, Funding, Hour, Quote

WARMUP = 176


def month(year, number):
    return int(datetime(year, number, 1, tzinfo=UTC).timestamp() * 1000)


def dates(period):
    if period not in ("2026-01", "2026-07"):
        raise ValueError("unknown research period")
    m = 1 if period == "2026-01" else 7
    return [month(2026, i) if i else month(2025, 12) for i in range(m - 1, m + 6)]


def label(ms):
    return datetime.fromtimestamp(ms / 1000, UTC).strftime("%Y-%m")


def native(sym):
    return ("1000" if sym in {"PEPE", "SHIB"} else "") + sym + "USDT"


def recover(folder: Path, period: str):
    """Run only when requested. Never query a provider during replay."""
    require_internal()
    folder.mkdir(exist_ok=True, parents=True)
    times = dates(period)
    with httpx.Client(timeout=30) as client:

        def fetch(url, **params):
            response = client.get(url, params=params)
            response.raise_for_status()
            return response

        for start, stop in itertools.pairwise(times):
            m = label(start)
            for a in ("BTC", "ETH"):
                p = folder / f"{a}-dvol-{m}.json"
                if not p.exists():
                    r = fetch(
                        "https://www.deribit.com/api/v2/public/get_volatility_index_data",
                        currency=a,
                        start_timestamp=start,
                        end_timestamp=stop,
                        resolution=3600,
                    )
                    if not r.json()["result"]["data"]:
                        raise ValueError("DVOL unavailable")
                    p.write_bytes(r.content)
            for a in UNIVERSE:
                s = native(a)
                for kind, route in (("futures", "futures/um"), ("spot", "spot")):
                    if kind == "spot" and a not in CARRY:
                        continue
                    p = folder / f"{a}-{kind}-{m}.csv"
                    if p.exists():
                        continue
                    name = f"{s}-1h-{m}"
                    r = fetch(f"https://data.binance.vision/data/{route}/monthly/klines/{s}/1h/{name}.zip")
                    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                        if z.getinfo(name + ".csv").file_size > 2_000_000:
                            raise ValueError("unexpected archive")
                        p.write_bytes(z.read(name + ".csv"))
        for a in UNIVERSE:
            p = folder / f"{a}-settlements.json"
            if p.exists():
                continue
            t = times[0]
            records = []
            while t < times[-1]:
                batch = fetch(
                    "https://fapi.binance.com/fapi/v1/fundingRate",
                    symbol=native(a),
                    startTime=t,
                    endTime=times[-1] - 1,
                    limit=1000,
                ).json()
                records.extend(batch)
                if len(batch) < 1000:
                    break
                if batch[-1]["fundingTime"] < t:
                    raise ValueError("stalled funding page")
                t = batch[-1]["fundingTime"] + 1
            p.write_text(json.dumps(records))


def load_archive(folder: Path, period: str):
    """Binance spot files use microseconds. Source candles and DVOL are start-stamped."""
    require_internal()
    times = dates(period)
    first = times[1] - WARMUP * HOUR
    stop = times[-1]
    hours = range(first, stop, HOUR)
    quotes = {t: {} for t in hours}
    dvol = {"BTC": {}, "ETH": {}}
    for start, end in itertools.pairwise(times):
        for a, series in dvol.items():
            data = json.loads((folder / f"{a}-dvol-{label(start)}.json").read_text())["result"]["data"]
            for t, *_, close in data:
                if not start <= t < end:
                    continue
                if t % HOUR or t + HOUR in series:
                    raise ValueError("ambiguous DVOL")
                series[t + HOUR] = float(close)
    for a in UNIVERSE:
        if a == "TON" and first >= TON_SETTLING:
            continue
        settlements = {}
        for r in json.loads((folder / f"{a}-settlements.json").read_text()):
            t = r["fundingTime"] // HOUR * HOUR
            if r["symbol"] != native(a) or t in settlements:
                raise ValueError("wrong or duplicate funding")
            settlements[t] = Funding(
                ts=r["fundingTime"], rate=float(r["fundingRate"]), mark=float(r["markPrice"])
            )
        candles = {"spot": {}, "futures": {}}
        for kind, bars in candles.items():
            if kind == "spot" and a not in CARRY:
                continue
            scale = 1000 if kind == "spot" else 1
            for m in times[:-1]:
                with (folder / f"{a}-{kind}-{label(m)}.csv").open() as file:
                    for row in csv.reader(file):
                        if row[0] == "open_time":
                            continue
                        t = int(row[0]) // scale + HOUR
                        if not first <= t < stop:
                            continue
                        if t % HOUR or int(row[6]) + 1 != t * scale or t in bars:
                            raise ValueError("duplicate or unclosed candle")
                        bars[t] = (float(row[4]), float(row[7]))
        for t in hours:
            close, volume = candles["futures"][t]
            spot = candles["spot"][t][0] if a in CARRY else None
            quotes[t][a] = Quote(close=close, volume=volume, spot=spot, settlement=settlements.get(t))
    return [
        Hour(
            end=t,
            available=t + LAG,
            btc_dvol=dvol["BTC"].get(t),
            eth_dvol=dvol["ETH"].get(t),
            quotes=quotes[t],
        )
        for t in hours
    ]
