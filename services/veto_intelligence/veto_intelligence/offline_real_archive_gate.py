"""Pinned exact-GitHub-source gate for VETO ZERO 2026-11-01 market archive.

Only attests identity with the previously frozen GitHub objects, NOT an exchange
signature, independent timestamp, prospective prediction, or trading authority.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import dataclass
from pathlib import Path

from veto_intelligence.offline_risk_forecaster import SYMBOLS, read_candles

ARCHIVE_ID = "2026-11-01T100000Z"
ROWS = 798
FIRST_OPEN_MS = 1790654400000
LAST_CLOSED_MS = 1793527200000
MANIFEST_BLOB_SHA1 = "5f40d79f4b746b5918834ca86ad698c7b1fd13ea"


@dataclass(frozen=True)
class SourcePin:
    sha256: str
    git_blob_sha1: str
    bytes: int


SOURCE_PINS = {
    "BTC": SourcePin(
        "4ea0fe62302669f198a9ac56209b8e2c00c227e2b6887e83539b9037ee47cb18",
        "80c55b8ff2e3bc30efda5b2b5910a9d9801cd8b3", 113355,
    ),
    "ETH": SourcePin(
        "cd469431aed365d5b905274dd1a01c1640157667411e45bee48b75402d2993a9",
        "1fd0c15a8bbdcbe02206e1b947cf75c34c1989dc", 112195,
    ),
    "SOL": SourcePin(
        "7b11f3e9ebaa681e774460949cde8658723d9f8481adcf4a63f8a1c3f7efec4e",
        "cf50ddd9626925fea184d2a2a9e85e805eed5be8", 114955,
    ),
}


def _git_blob_sha1(data: bytes) -> str:
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\x00" + data).hexdigest()


def verify_exact_original(archive_dir: str | Path) -> dict:
    """Reject even a self-consistent substitute archive with different source bytes.

    Manifest self-consistency alone is insufficient because a synthetic sample
    can include its own valid manifest and hashes.
    """
    root = Path(archive_dir)
    manifest_bytes = (root / "manifest.json").read_bytes()
    if _git_blob_sha1(manifest_bytes) != MANIFEST_BLOB_SHA1:
        raise ValueError("PINNED_ORIGINAL_MANIFEST_MISMATCH")
    manifest = json.loads(manifest_bytes)
    if manifest.get("snapshot_cutoff_utc") != "2026-11-01T10:00:00.000Z" or manifest.get("scientific_validated") is not False:
        raise ValueError("INVALID_ORIGINAL_MANIFEST_CLAIMS")
    files = manifest.get("files", {})
    if not isinstance(files, dict) or set(files) != {s + "USDT" for s in SYMBOLS}:
        raise ValueError("INVALID_PINNED_ASSET_UNIVERSE")
    details = {}
    for sym in SYMBOLS:
        fname = sym + "USDT.json"
        path = root / fname
        data = path.read_bytes()
        pin = SOURCE_PINS[sym]
        if len(data) != pin.bytes:
            raise ValueError("PINNED_ORIGINAL_BYTE_LENGTH_MISMATCH_" + sym)
        actual_sha = hashlib.sha256(data).hexdigest()
        if actual_sha != pin.sha256 or _git_blob_sha1(data) != pin.git_blob_sha1:
            raise ValueError("PINNED_ORIGINAL_MARKET_BYTES_MISMATCH_" + sym)
        bars, reader_sha = read_candles(path)
        if len(bars) != ROWS or bars[0].open_ms != FIRST_OPEN_MS or bars[-1].closed_ms != LAST_CLOSED_MS:
            raise ValueError("PINNED_ORIGINAL_CANDLE_WINDOW_MISMATCH_" + sym)
        recorded = files[fname]
        if recorded["sha256"] != actual_sha or recorded["bytes"] != len(data):
            raise ValueError("PINNED_MANIFEST_CONTRADICTS_BYTES_" + sym)
        if reader_sha != actual_sha:
            raise ValueError("PINNED_READER_HASH_MISMATCH_" + sym)
        details[sym] = {"sha256": actual_sha, "git_blob_sha1": pin.git_blob_sha1, "closed_hourly_bars": len(bars)}
    return {
        "archive_id": ARCHIVE_ID,
        "classification": "MATCHES_SPECIFIC_FROZEN_GITHUB_MARKET_OBJECTS",
        "data": details,
        "exchange_attested": False,
        "independently_timestamped": False,
        "scientifically_validated": False,
        "trade_execution_authorized": False,
    }


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description="VETO ZERO verify exact frozen market bytes, not synthetic fixtures")
    cli.add_argument("--archive-dir", required=True)
    args = cli.parse_args(argv)
    try:
        receipt = verify_exact_original(args.archive_dir)
        print(json.dumps(receipt, indent=2, sort_keys=True))
        return 0
    except (ValueError, OSError, TypeError, KeyError, json.JSONDecodeError) as exc:
        print("VETO ZERO source refused: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
