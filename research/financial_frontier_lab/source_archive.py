"""Immutable content-addressed private CSV preservation for future E1a replays.

Does not assert exchange signatures, upstream provenance or independent science.
"""
from __future__ import annotations

import hashlib
from pathlib import Path
import re

from .engine import read_bars

_SHA = re.compile(r"^[0-9a-f]{64}$")
_LIMIT = 180
_MAX_BYTES = 6_000_000


def freeze_source(home: Path, symbol: str, data_sha256: str) -> dict:
    if symbol not in ("BTCUSDT", "ETHUSDT", "SOLUSDT") or not _SHA.fullmatch(data_sha256):
        raise ValueError("Non-allowlisted market source or invalid fingerprint")
    source = home / f"binance_futures_{symbol}_15m.csv"
    if source.is_symlink() or not source.is_file() or source.stat().st_size > _MAX_BYTES:
        raise ValueError("Missing, unsafe or oversized raw research source")
    _, verified_sha = read_bars(source)
    if verified_sha != data_sha256:
        raise ValueError("Live market source no longer matches recorded SHA256")
    private = home / "datasets"
    if private.is_symlink():
        raise ValueError("Untrusted private data archive")
    private.mkdir(parents=True, exist_ok=True)
    existing = list(private.glob("*.csv"))
    if len(existing) >= _LIMIT and not (private / (data_sha256 + ".csv")).exists():
        raise ValueError("Dataset archive cap exceeded: controlled rollover required")
    dest = private / (data_sha256 + ".csv")
    if dest.is_symlink():
        raise ValueError("Archived source path is symlinked")
    content = source.read_bytes()
    if hashlib.sha256(content).hexdigest() != data_sha256:
        raise ValueError("Source changed during scientific archival")
    newly_saved = False
    if dest.exists():
        if not dest.is_file() or hashlib.sha256(dest.read_bytes()).hexdigest() != data_sha256:
            raise ValueError("Archived source was modified")
    else:
        with dest.open("xb") as handle:
            handle.write(content)
        newly_saved = True
    return {
        "archiveStatus": "IMMUTABLE_PRIVATE_RESEARCH_INPUT",
        "dataSha256": data_sha256,
        "symbol": symbol,
        "rawFileArchived": True,
        "newArchive": newly_saved,
        "tradeAuthority": "BLOCKED",
    }
