"""Bybit quote-saver historical-depth archive provenance gate (research-only).

No side effect by default. Explicit --download processes a bounded archive.
An ob200/ob500 stream is NOT the newer Bybit orderbook.full feed; never
upgrade partial depth or non-verified u continuity into scientific evidence.
"""
from __future__ import annotations

import argparse
from datetime import date
import hashlib
from html.parser import HTMLParser
import io
import json
from pathlib import Path
import re
import tempfile
import urllib.parse
import urllib.request
import zipfile

SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
ORIGIN = "https://quote-saver.bycsi.com"
MAX_INDEX_BYTES = 4_000_000
DEFAULT_MAX_ZIP_BYTES = 200_000_000
DEFAULT_MAX_UNPACKED_MEMBER = 1_000_000_000
MAX_LINE_BYTES = 2_000_000
VERSION = "e1b-archive-provenance-v1"
FILE_PATTERN = re.compile(
    r"^(?P<date>\d{4}-\d{2}-\d{2})_(?P<symbol>[A-Z0-9]+)_ob(?P<depth>\d+)\.data\.zip$"
)


class SourceError(ValueError):
    pass


class _Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.hrefs: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "a":
            self.hrefs.extend(v for k, v in attrs if k == "href" and v is not None)


def validate_archive_name(name: str, symbol: str) -> dict[str, str | int]:
    if symbol not in SYMBOLS:
        raise SourceError("Unsupported symbol")
    if name != Path(name).name or "/" in name or "\\" in name:
        raise SourceError("Archive basename required")
    match = FILE_PATTERN.fullmatch(name)
    if not match or match["symbol"] != symbol:
        raise SourceError("Archive name does not match symbol/format")
    try:
        parsed = date.fromisoformat(match["date"])
    except ValueError as exc:
        raise SourceError("Invalid archive date") from exc
    if parsed > date.today():
        raise SourceError("Future archive not allowed")
    depth = int(match["depth"])
    if depth not in (50, 200, 500, 1000):
        raise SourceError("Unrecognized sampled depth")
    return {"date": match["date"], "symbol": symbol, "depth": depth, "name": name}


def parse_index(html: str, symbol: str) -> list[dict[str, str | int]]:
    parser = _Links()
    parser.feed(html)
    records: list[dict[str, str | int]] = []
    seen: set[str] = set()
    for href in parser.hrefs:
        parsed = urllib.parse.urlparse(href)
        if parsed.scheme or parsed.netloc or parsed.query or parsed.fragment:
            continue
        basename = urllib.parse.unquote(parsed.path)
        if "/" in basename:
            continue
        try:
            record = validate_archive_name(basename, symbol)
        except SourceError:
            continue
        if basename in seen:
            continue
        seen.add(basename)
        records.append(record)
    return sorted(records, key=lambda row: (str(row["date"]), int(row["depth"])))


def _read_index(fetch: object, url: str) -> str:
    with fetch(url, timeout=20) as response:
        if urllib.parse.urlparse(response.geturl()).hostname != "quote-saver.bycsi.com":
            raise SourceError("Unexpected redirect for source index")
        content = response.read(MAX_INDEX_BYTES + 1)
        if len(content) > MAX_INDEX_BYTES:
            raise SourceError("Source index exceeds bound")
        return content.decode("utf-8")


def fetch_index(symbol: str, fetch: object = urllib.request.urlopen) -> list[dict[str, str | int]]:
    if symbol not in SYMBOLS:
        raise SourceError("Unsupported symbol")
    return parse_index(
        _read_index(fetch, f"{ORIGIN}/orderbook/linear/{symbol}/"), symbol
    )


def summarize_index(records: list[dict[str, str | int]], symbol: str) -> dict[str, object]:
    depths: dict[str, int] = {}
    for r in records:
        if r["symbol"] != symbol:
            raise SourceError("Cross-symbol record in manifest")
        k = str(r["depth"])
        depths[k] = depths.get(k, 0) + 1
    return {
        "symbol": symbol,
        "archive_count": len(records),
        "first": records[0]["name"] if records else None,
        "last": records[-1]["name"] if records else None,
        "depth_counts": depths,
        "source_profile": "SAMPLED_LIMITED_DEPTH_SNAPSHOT_DELTA",
        "historical_full_depth_verified": False,
        "sequence_completeness_verified": False,
        "status": "ARCHIVE_INDEX_ONLY_NO_MARKET_STUDY",
    }


def _stream_zip(
    url: str,
    target: Path,
    max_bytes: int,
    fetch: object = urllib.request.urlopen,
) -> tuple[str, int]:
    if not 0 < max_bytes <= 2_000_000_000:
        raise SourceError("Bad download cap")
    final = Path(target)
    final.parent.mkdir(parents=True, exist_ok=True)
    if final.exists():
        raise SourceError("Refusing to overwrite an existing research archive")
    digest = hashlib.sha256()
    total = 0
    with tempfile.NamedTemporaryFile(dir=final.parent, prefix=".frontier-", suffix=".tmp", delete=False) as tmp:
        temporary = Path(tmp.name)
        try:
            with fetch(url, timeout=30) as response:
                if urllib.parse.urlparse(response.geturl()).hostname != "quote-saver.bycsi.com":
                    raise SourceError("Unexpected archive host redirect")
                declared = response.headers.get("Content-Length") if hasattr(response, "headers") else None
                if declared and int(declared) > max_bytes:
                    raise SourceError("Archive Content-Length exceeds cap")
                while True:
                    block = response.read(1024 * 1024)
                    if not block:
                        break
                    total += len(block)
                    if total > max_bytes:
                        raise SourceError("Compressed archive exceeds cap")
                    digest.update(block)
                    tmp.write(block)
            tmp.flush()
            if not zipfile.is_zipfile(temporary):
                raise SourceError("Downloaded payload is not a ZIP archive")
            temporary.replace(final)
        except BaseException:
            temporary.unlink(missing_ok=True)
            raise
    return digest.hexdigest(), total


def inspect_zip(
    path: Path,
    symbol: str,
    *,
    max_rows: int = 1000,
    max_unpacked_member: int = DEFAULT_MAX_UNPACKED_MEMBER,
) -> dict[str, object]:
    if symbol not in SYMBOLS or not 0 < max_rows <= 50_000:
        raise SourceError("Unsupported symbol/row bound")
    if not 0 < max_unpacked_member <= 5_000_000_000:
        raise SourceError("Invalid uncompressed cap")
    if not zipfile.is_zipfile(path):
        raise SourceError("Archive is not ZIP")
    with zipfile.ZipFile(path) as bundle:
        info = [member for member in bundle.infolist() if not member.is_dir()]
        if len(info) != 1:
            raise SourceError("Archive must contain exactly one data member")
        member = info[0]
        if "/" in member.filename or "\\" in member.filename or member.filename.startswith("."):
            raise SourceError("Path or hidden member not accepted")
        if member.flag_bits & 0x1:
            raise SourceError("Encrypted ZIP not accepted")
        if member.file_size > max_unpacked_member:
            raise SourceError("ZIP member exceeds uncompressed limit")
        # Sample intentionally bounded. CRC of entire member is NOT verified here.
        types: dict[str, int] = {}
        topic_samples: set[str] = set()
        first_time: int | None = None
        last_time: int | None = None
        seen_rows = 0
        id_regressions = 0
        missing_seq = 0
        previous_u: int | None = None
        with bundle.open(member) as raw:
            while True:
                line = raw.readline(MAX_LINE_BYTES + 1)
                if not line:
                    break
                if len(line) > MAX_LINE_BYTES:
                    raise SourceError("One record exceeds bounded length")
                if not line.strip():
                    continue
                try:
                    packet = json.loads(line)
                except (json.JSONDecodeError, UnicodeDecodeError) as exc:
                    raise SourceError("Expected newline-delimited JSON packets") from exc
                if not isinstance(packet, dict) or not isinstance(packet.get("data"), dict):
                    raise SourceError("Unrecognized market packet envelope")
                topic = packet.get("topic")
                data = packet["data"]
                if not isinstance(topic, str) or not topic.endswith(f".{symbol}"):
                    raise SourceError("Archive contains unexpected symbol/topic")
                if not isinstance(data.get("b"), list) or not isinstance(data.get("a"), list):
                    raise SourceError("Malformed orderbook levels")
                update = packet.get("type")
                if update not in ("snapshot", "delta"):
                    raise SourceError("Unknown update type")
                try:
                    ts = int(packet["ts"])
                    uid = int(data["u"])
                except (KeyError, ValueError, TypeError) as exc:
                    raise SourceError("Missing update identity") from exc
                if ts <= 0 or uid < 0:
                    raise SourceError("Bad timestamp/update ID")
                if first_time is None:
                    first_time = ts
                last_time = ts
                if previous_u is not None and uid < previous_u and uid != 1 and update != "snapshot":
                    id_regressions += 1
                previous_u = uid
                if not isinstance(data.get("seq"), int):
                    missing_seq += 1
                types[update] = types.get(update, 0) + 1
                topic_samples.add(topic)
                seen_rows += 1
                if seen_rows >= max_rows:
                    break
    return {
        "status": "BOUNDED_SAMPLE_ONLY",
        "sampled_rows": seen_rows,
        "first_ts_ms": first_time,
        "last_sample_ts_ms": last_time,
        "types": types,
        "topics": sorted(topic_samples),
        "missing_seq_rows": missing_seq,
        "update_id_regressions_in_sample": id_regressions,
        "sample_is_not_full_archive": True,
        "zip_crc_verified_for_all_bytes": False,
        "source_profile": "BYBIT_PARTIAL_DEPTH_NOT_FULL",
        "scientific_claim": "NONE",
        "sequence_continuity_proven": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Read-only historical source audit (no trading).")
    parser.add_argument("--symbol", choices=SYMBOLS, default="BTCUSDT")
    parser.add_argument("--date", help="Exact archive YYYY-MM-DD to inspect")
    parser.add_argument("--download", action="store_true", help="Explicitly authorize one bounded ZIP download")
    parser.add_argument("--output-dir", type=Path, default=Path(".frontier-archive"))
    parser.add_argument("--max-download-bytes", type=int, default=DEFAULT_MAX_ZIP_BYTES)
    parser.add_argument("--max-sample-rows", type=int, default=1000)
    args = parser.parse_args()
    records = fetch_index(args.symbol)
    report: dict[str, object] = {"schema": VERSION, **summarize_index(records, args.symbol)}
    if args.download:
        if not args.date:
            parser.error("--download also requires --date")
        chosen = [r for r in records if r["date"] == args.date]
        if len(chosen) != 1:
            parser.error("Expected exactly one dated depth archive; supply a listed date")
        name = str(chosen[0]["name"])
        url = f"{ORIGIN}/orderbook/linear/{args.symbol}/{name}"
        sha, size = _stream_zip(url, args.output_dir / name, args.max_download_bytes)
        report["download"] = {
            "filename": name, "sha256": sha, "compressed_bytes": size,
            "sampling": inspect_zip(args.output_dir / name, args.symbol, max_rows=args.max_sample_rows),
            "rights_review": "PENDING",
            "research_admission": "NOT_APPROVED",
        }
    print(json.dumps(report, indent=2, ensure_ascii=False, sort_keys=True))


if __name__ == "__main__":
    main()
