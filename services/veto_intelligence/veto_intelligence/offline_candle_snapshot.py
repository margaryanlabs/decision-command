"""VETO ZERO: public, read-only Binance USD-M hourly candle snapshot downloader.

No credentials, accounts, Supabase, Railway, orders or paid services. Fails closed
on provider blocking/HTTP errors, partial candles, gaps, or malformed payloads.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from veto_intelligence.offline_risk_forecaster import HOUR_MS, SYMBOLS, read_candles

HOST = "https://fapi.binance.com/fapi/v1/klines"


def fetch_snapshot(symbol: str, *, limit: int = 1000, now: datetime | None = None,
                   transport=None) -> bytes:
    if symbol not in SYMBOLS or type(limit) is not int or not 300 <= limit <= 1500:
        raise ValueError("UNSUPPORTED_ASSET_OR_LIMIT")
    wall = now or datetime.now(timezone.utc)
    if wall.tzinfo is None or wall.utcoffset() is None:
        raise ValueError("NOW_MUST_BE_AWARE")
    request = Request(HOST + "?" + urlencode({"symbol": symbol + "USDT", "interval": "1h", "limit": limit}),
                      headers={"Accept": "application/json", "User-Agent": "VETO-ZERO-research/1.0"})
    opener = transport or urlopen
    try:
        with opener(request, timeout=20) as response:
            # A maximum of 1500 arrays of 12 values is much smaller than 2 MB.
            payload = response.read(2_000_001)
    except (HTTPError, URLError, TimeoutError, OSError) as exc:
        raise ValueError("PUBLIC_MARKET_PROVIDER_UNAVAILABLE") from exc
    if len(payload) > 2_000_000:
        raise ValueError("SOURCE_RESPONSE_TOO_LARGE")
    try:
        raw = json.loads(payload)
    except (UnicodeError, ValueError) as exc:
        raise ValueError("SOURCE_NOT_JSON") from exc
    if not isinstance(raw, list) or len(raw) < 300 or len(raw) > limit:
        raise ValueError("SOURCE_INCOMPLETE")
    if any(not isinstance(row, list) or len(row) < 8 or type(row[0]) is not int for row in raw):
        raise ValueError("MALFORMED_PROVIDER_ROWS")
    wall_ms = int(wall.timestamp() * 1000)
    # The provider often includes a forming current-hour candle. Remove it only
    # at the end; interior future/partial rows are invalid.
    if raw[-1][0] + HOUR_MS > wall_ms:
        raw = raw[:-1]
    if len(raw) < 300 or any(row[0] + HOUR_MS > wall_ms for row in raw):
        raise ValueError("UNCLOSED_CANDLE_IN_ARCHIVE")
    # use the same strict OHLCV/time validation as model training; no silent interpolation.
    import tempfile
    with tempfile.TemporaryDirectory() as directory:
        file = Path(directory) / "snapshot.json"
        file.write_text(json.dumps(raw), encoding="utf8")
        read_candles(file)
    return (json.dumps(raw, separators=(",", ":"), allow_nan=False) + "\n").encode("utf8")


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description="VETO ZERO: read-only public Binance 1h snapshots")
    cli.add_argument("--out-dir", required=True)
    cli.add_argument("--limit", type=int, default=1000)
    args = cli.parse_args(argv)
    try:
        # Collect and validate ALL assets before saving any files to disk.
        snapshots = {symbol: fetch_snapshot(symbol, limit=args.limit) for symbol in SYMBOLS}
        # The provider is queried sequentially, potentially across an hour
        # boundary. All three assets must cover exactly the same closed bars.
        timelines = {symbol: [row[0] for row in json.loads(data)]
                     for symbol, data in snapshots.items()}
        if any(timelines[symbol] != timelines[SYMBOLS[0]] for symbol in SYMBOLS[1:]):
            raise ValueError("SOURCE_CROSS_ASSET_TIMELINE_MISMATCH")
        receipt = {
            "schema": "veto-zero-public-source-snapshot-v1",
            "source": HOST,
            "captured_utc": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
            "complete": True,
            "exchange_attested": False,
            "source_sha256": {symbol: hashlib.sha256(data).hexdigest()
                              for symbol, data in snapshots.items()},
            "closed_bars_each": len(timelines[SYMBOLS[0]]),
        }
        folder = Path(args.out_dir)
        # Every download is an immutable, new snapshot directory. Never add to or
        # replace an existing research directory, including an empty one.
        folder.parent.mkdir(parents=True, exist_ok=True)
        folder.mkdir(exist_ok=False)
        try:
            for symbol, data in snapshots.items():
                file = folder / (symbol + "USDT.json")
                with file.open("xb") as stream:
                    stream.write(data)
            # Completion receipt is the last write, never issued before all
            # three source snapshots have been fully persisted.
            with (folder / "capture_receipt.json").open("x", encoding="utf8") as stream:
                json.dump(receipt, stream, indent=2, sort_keys=True)
                stream.write("\n")
        except BaseException:
            # Roll back only the three files we created in our newly allocated
            # directory. Avoid leaving a misleading partial 1/3 or 2/3 archive.
            for symbol in SYMBOLS:
                (folder / (symbol + "USDT.json")).unlink(missing_ok=True)
            (folder / "capture_receipt.json").unlink(missing_ok=True)
            folder.rmdir()
            raise
        print(json.dumps({"saved": len(snapshots), "directory": str(folder), "source": HOST,
                          "role": "PUBLIC_READ_ONLY", "exchange_attested": False}))
        return 0
    except (ValueError, OSError) as exc:
        print("VETO ZERO: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
