"""Reconcile Binance hourly inputs against daily trade records during the October discrepancy."""

import csv
import hashlib
import zipfile
from decimal import Decimal, localcontext

from ..exchange import HOUR

START = 1730145600000  # 2024-10-28 20:00 UTC
END = START + 2 * HOUR
KINDS = ("trades", "aggTrades")


def daily_name(instrument, kind):
    return f"{instrument}-{kind}-2024-10-28"


def recover_evidence(fetch, folder, asset, instrument, hours):
    for t in range(hours.start - HOUR, hours.stop - HOUR, 1000 * HOUR):
        path = folder / f"{asset}-rest-{t}.csv"
        if not path.exists():
            bars = fetch(
                "https://fapi.binance.com/fapi/v1/klines",
                symbol=instrument,
                interval="1h",
                startTime=t,
                endTime=min(t + 1000 * HOUR, hours.stop - HOUR) - 1,
                limit=1000,
            ).json()
            with path.open("w", newline="") as file:
                csv.writer(file).writerows(bars)
    for kind in KINDS:
        name = daily_name(instrument, kind)
        url = f"https://data.binance.vision/data/futures/um/daily/{kind}/{instrument}/{name}.zip"
        for suffix, ext in ((".sha256", ".CHECKSUM"), (".zip", "")):
            path = folder / (asset + "-" + kind + suffix)
            if not path.exists():
                path.write_bytes(fetch(url + ext).content)


def trade_rows(folder, asset, instrument, kind):
    name = daily_name(instrument, kind)
    path = folder / f"{asset}-{kind}.zip"
    checksum, source = path.with_suffix(".sha256").read_text().split()
    with path.open("rb") as stream:
        if source != name + ".zip" or hashlib.file_digest(stream, "sha256").hexdigest() != checksum:
            raise ValueError("invalid trade checksum or instrument")
    index = 4 if kind == "trades" else 5
    with zipfile.ZipFile(path) as z:
        if z.getinfo(name + ".csv").file_size > 1_000_000_000:
            raise ValueError("unexpected daily trade archive")
        with z.open(name + ".csv") as data:
            next(data)
            last = 0
            for line in data:
                fields = line.split(b",")
                ts = int(fields[index])
                if ts < START - 2000:
                    continue
                if ts >= END + 2000:
                    break
                if ts < last:
                    raise ValueError("out of order trade")
                last = ts
                yield ts, fields


def rebuild(trades, groups):
    """Verify aggregate quantities against constituent trades, then bucket by individual time."""
    with localcontext() as context:
        context.prec = 50
        raw = {}
        minutes = set()
        totals = {}
        previous = -1
        for ts, r in trades:
            tid = int(r[0])
            price, size, quote = (Decimal(x.decode()) for x in r[1:4])
            if tid <= previous or min(price, size) <= 0 or price * size != quote:
                raise ValueError("invalid trade evidence")
            raw[tid] = (ts, price, size)
            previous = tid
            if START <= ts < END:
                t = ts // HOUR * HOUR + HOUR
                minutes.add(ts // 60000)
                totals[t] = (price, totals.get(t, (None, 0))[1] + quote)
        last = None
        for ts, r in groups:
            if not START - 1000 <= ts < END:
                continue
            gid, low, high = int(r[0]), int(r[3]), int(r[4])
            if not 0 <= low <= high <= low + 100_000:
                raise ValueError("invalid trade group range")
            if last is not None and gid != last + 1:
                raise ValueError("aggregate trade gap")
            last = gid
            price = Decimal(r[1].decode())
            quantity = Decimal(0)
            for tid in range(low, high + 1):
                if tid in raw:
                    stamp, value, size = raw.pop(tid)
                    if value != price or not ts <= stamp <= ts + 1000:
                        raise ValueError("trade group mismatch")
                    quantity += size
            if quantity <= 0 or quantity != Decimal(r[2].decode()):
                raise ValueError("trade quantity mismatch")
        if len(minutes) != 120 or any(START <= ts < END for ts, _, _ in raw.values()):
            raise ValueError("incomplete trade evidence")
        return {end: (float(px), float(volume)) for end, (px, volume) in totals.items()}


def verified_futures(folder, asset, instrument, hours, monthly):
    rest = {}
    for t in range(hours.start - HOUR, hours.stop - HOUR, 1000 * HOUR):
        with (folder / f"{asset}-rest-{t}.csv").open() as file:
            for row in csv.reader(file):
                end = int(row[0]) + HOUR
                if end in rest or end not in hours or int(row[6]) + 1 != end:
                    raise ValueError("ambiguous REST evidence")
                rest[end] = (float(row[4]), float(row[7]))
    if set(monthly) != set(hours) or set(rest) != set(hours):
        raise ValueError("incomplete futures panel")
    if any(rest[t] != monthly[t] for t in hours if not START < t <= END):
        raise ValueError("unexpected archive disagreement")
    # Both kline feeds have inconsistent volume here. Use the same trade-level
    # evidence for all 40 contracts and both hours. No forward-filled prices.
    return monthly | rebuild(*(trade_rows(folder, asset, instrument, kind) for kind in KINDS))
