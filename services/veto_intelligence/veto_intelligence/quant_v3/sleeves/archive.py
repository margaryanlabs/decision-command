"""Optional read-only recovery of pinned research windows from public sources."""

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
from .trade_evidence import recover_evidence, verified_futures

WARMUP = 176
STRESS = "2024-09"
TRAINING = "2024-training"
SMOKE = "2026-12-25"


def month(year, number):
    return int(datetime(year, number, 1, tzinfo=UTC).timestamp() * 1000)


def dates(period):
    if period == TRAINING:
        return [month(2024, i) for i in range(6, 10)]
    if period == STRESS:
        return [month(2024, i) for i in range(8, 13)]
    if period == SMOKE:
        start = month(2026, 12) + 24 * 24 * HOUR
        return [start - (WARMUP + 1) * HOUR, start + 65 * HOUR]
    if period not in ("2026-01", "2026-07"):
        raise ValueError("unknown research period")
    m = 1 if period == "2026-01" else 7
    return [month(2026, i) if i else month(2025, 12) for i in range(m - 1, m + 6)]


def label(ms):
    return datetime.fromtimestamp(ms / 1000, UTC).strftime("%Y-%m")


def native(sym):
    return ("1000" if sym in {"PEPE", "SHIB"} else "") + sym + "USDT"


def extract(response, name, path):
    with zipfile.ZipFile(io.BytesIO(response.content)) as z:
        if z.getinfo(name + ".csv").file_size > 2_000_000:
            raise ValueError("unexpected archive")
        path.write_bytes(z.read(name + ".csv"))


def recover(folder: Path, period: str):
    """Run only when requested. Never query a provider during replay."""
    require_internal()
    folder.mkdir(exist_ok=True, parents=True)
    times = dates(period)
    assets = [s for s in UNIVERSE if s != "TON" or times[0] < TON_SETTLING]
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
            for a in assets:
                s = native(a)
                if period in (STRESS, TRAINING):
                    path = folder / f"{a}-fr-{m}.csv"
                    if not path.exists():
                        archive = f"{s}-fundingRate-{m}"
                        url = f"https://data.binance.vision/data/futures/um/monthly/fundingRate/{s}"
                        extract(fetch(f"{url}/{archive}.zip"), archive, path)
                for kind, route in (("futures", "futures/um"), ("spot", "spot")):
                    if kind == "spot" and a not in CARRY:
                        continue
                    p = folder / f"{a}-{kind}-{m}.csv"
                    if p.exists():
                        continue
                    if period == SMOKE:
                        root = (
                            "https://api.binance.com/api/v3"
                            if kind == "spot"
                            else "https://fapi.binance.com/fapi/v1"
                        )
                        rows = fetch(
                            f"{root}/klines",
                            symbol=s,
                            interval="1h",
                            startTime=start,
                            endTime=stop - 1,
                            limit=1000,
                        ).json()
                        with p.open("w", newline="") as out:
                            csv.writer(out).writerows(rows)
                    else:
                        name = f"{s}-1h-{m}"
                        url = f"https://data.binance.vision/data/{route}/monthly/klines/{s}/1h"
                        extract(fetch(f"{url}/{name}.zip"), name, p)
        for a in assets:
            if period == STRESS:
                recover_evidence(
                    fetch, folder, a, native(a), range(times[1] - WARMUP * HOUR, times[-1], HOUR)
                )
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


def crosscheck_funding(folder, asset, times, first, settlements):
    """Validate REST settlement clocks and rates against Binance monthly payment files."""
    expected = {}
    for start in times[:-1]:
        with (folder / f"{asset}-fr-{label(start)}.csv").open() as file:
            for row in csv.DictReader(file):
                ts = int(row["calc_time"])
                if not first <= ts < times[-1]:
                    continue
                t = ts // HOUR * HOUR
                if t in expected:
                    raise ValueError(f"duplicate settlement evidence {asset}")
                expected[t] = (ts, float(row["last_funding_rate"]), int(row["funding_interval_hours"]))
    actual = {t: (f.ts, f.rate) for t, f in settlements.items() if first <= t < times[-1]}
    if not expected or actual != {t: pair[:2] for t, pair in expected.items()}:
        raise ValueError(f"funding sources disagree {asset}")
    for left, right in itertools.pairwise(sorted(expected)):
        if right - left != expected[right][2] * HOUR:
            raise ValueError(f"funding cadence disagreement {asset}")


def candle_end(row, kind, period):
    # Historical spot switched to microseconds in 2025. REST retains milliseconds.
    scale = 1000 if kind == "spot" and period in ("2026-01", "2026-07") else 1
    opened = int(row[0])
    if opened % (scale * HOUR) or int(row[6]) + 1 != opened + scale * HOUR:
        raise ValueError("unaligned or unclosed candle")
    return opened // scale + HOUR


def load_archive(folder: Path, period: str):
    """Source candles and DVOL are start-stamped."""
    require_internal()
    times = dates(period)
    first = times[0] + HOUR if period == SMOKE else times[1] - WARMUP * HOUR
    stop = times[-1]
    if period == TRAINING:
        from .validation import TRAIN

        first = stop - (TRAIN + WARMUP) * HOUR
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
        if period in (STRESS, TRAINING):
            crosscheck_funding(folder, a, times, first, settlements)
        candles = {"spot": {}, "futures": {}}
        for kind, bars in candles.items():
            if kind == "spot" and a not in CARRY:
                continue
            for m in times[:-1]:
                with (folder / f"{a}-{kind}-{label(m)}.csv").open() as file:
                    for row in csv.reader(file):
                        if row[0] == "open_time":
                            continue
                        t = candle_end(row, kind, period)
                        if not first <= t < stop:
                            continue
                        if t in bars:
                            raise ValueError("duplicate or unclosed candle")
                        bars[t] = (float(row[4]), float(row[7]))
        if period == STRESS:
            candles["futures"] = verified_futures(folder, a, native(a), hours, candles["futures"])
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
