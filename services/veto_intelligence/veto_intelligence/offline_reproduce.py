"""Reproduce a VETO ZERO retrospective benchmark from a frozen source manifest.

Research-only and entirely offline. Refuses to evaluate data that do not match
frozen source hashes and clock boundaries. Not independent market attestation.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from veto_intelligence.offline_risk_evaluation import evaluate
from veto_intelligence.offline_risk_forecaster import HOUR_MS, SYMBOLS, read_candles

SCHEMA = "veto-zero-closed-historical-benchmark-v1"
EXPECTED_INSTRUMENTS = tuple(symbol + "USDT" for symbol in SYMBOLS)


def frozen_source_check(archive_dir: str | Path) -> dict:
    root = Path(archive_dir)
    manifest_path = root / "manifest.json"
    payload = manifest_path.read_bytes()
    if len(payload) > 100_000:
        raise ValueError("SOURCE_MANIFEST_TOO_LARGE")
    try:
        manifest = json.loads(payload)
    except (ValueError, UnicodeError) as exc:
        raise ValueError("INVALID_SOURCE_MANIFEST") from exc
    if not isinstance(manifest, dict) or manifest.get("schema") != SCHEMA:
        raise ValueError("UNKNOWN_FROZEN_ARCHIVE_SCHEMA")
    if manifest.get("source_archive_attestation") != "NONE_PUBLIC_API_UNATTESTED":
        raise ValueError("UNSUPPORTED_SOURCE_ATTESTATION_CLAIM")
    if manifest.get("scientific_validated") is not False or manifest.get("profitability_claim") is not False:
        raise ValueError("UNSUPPORTED_SCIENTIFIC_AUTHORITY")
    if manifest.get("frozen_universe") != list(EXPECTED_INSTRUMENTS):
        raise ValueError("FROZEN_UNIVERSE_MISMATCH")
    cut = manifest.get("snapshot_cutoff_utc")
    if not isinstance(cut, str):
        raise ValueError("BAD_FROZEN_CUTOFF")
    try:
        cutoff = datetime.fromisoformat(cut.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("BAD_FROZEN_CUTOFF") from exc
    if cutoff.utcoffset() is None or cutoff.utcoffset().total_seconds() != 0:
        raise ValueError("BAD_FROZEN_CUTOFF")
    cutoff_ms = int(cutoff.timestamp() * 1000)
    if cutoff_ms % HOUR_MS:
        raise ValueError("CUT_OFF_NOT_HOURLY")
    files = manifest.get("files")
    if not isinstance(files, dict) or set(files) != set(EXPECTED_INSTRUMENTS):
        raise ValueError("MISSING_ARCHIVE_MANIFEST_ENTRIES")
    hashes = {}
    timeline = None
    for instrument in EXPECTED_INSTRUMENTS:
        entry = files[instrument]
        if not isinstance(entry, dict) or entry.get("symbol") != instrument:
            raise ValueError("INVALID_SOURCE_FILE_METADATA")
        path = root / (instrument + ".json")
        data = path.read_bytes()
        actual_hash = hashlib.sha256(data).hexdigest()
        if entry.get("sha256") != actual_hash or entry.get("bytes") != len(data):
            raise ValueError("FROZEN_SOURCE_HASH_MISMATCH_" + instrument)
        candles, independently_computed_hash = read_candles(path)
        if independently_computed_hash != actual_hash:
            raise ValueError("SOURCE_READER_DIGEST_DISAGREEMENT")
        if entry.get("count") != len(candles):
            raise ValueError("FROZEN_ROW_COUNT_MISMATCH")
        first = datetime.fromtimestamp(candles[0].open_ms / 1000, tz=timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        last = datetime.fromtimestamp(candles[-1].closed_ms / 1000, tz=timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        if entry.get("first_open_utc") != first or entry.get("last_close_utc") != last:
            raise ValueError("FROZEN_CLOCK_BOUNDS_MISMATCH")
        if candles[-1].closed_ms > cutoff_ms:
            raise ValueError("SOURCE_AFTER_FROZEN_CUTOFF")
        current_timeline = tuple(x.open_ms for x in candles)
        if timeline is not None and current_timeline != timeline:
            raise ValueError("FROZEN_INSTRUMENTS_NOT_ALIGNED")
        timeline = current_timeline
        hashes[instrument] = actual_hash
    return {"manifest_sha256": hashlib.sha256(payload).hexdigest(),
            "source_sha256": hashes, "snapshot_cutoff_utc": cut,
            "first_open_utc": files[EXPECTED_INSTRUMENTS[0]]["first_open_utc"],
            "last_close_utc": files[EXPECTED_INSTRUMENTS[0]]["last_close_utc"],
            "aligned_closed_bars_each": len(timeline),
            "source_attested": False, "historical_archive_verified_locally": True}


def reproduce(archive_dir: str | Path, *, draws: int = 300, now: datetime | None = None) -> dict:
    frozen = frozen_source_check(archive_dir)
    clock = now or datetime.now(timezone.utc)
    if clock.tzinfo is None or clock.utcoffset() is None:
        raise ValueError("UTC_CLOCK_REQUIRED")
    cutoff = datetime.fromisoformat(frozen["snapshot_cutoff_utc"].replace("Z", "+00:00"))
    if clock.astimezone(timezone.utc) < cutoff:
        raise ValueError("ARCHIVE_CUTOFF_IN_FUTURE")
    outcome = evaluate(archive_dir, now=clock, draws=draws)
    if {name + "USDT": value for name, value in outcome["inputs_sha256"].items()} != frozen["source_sha256"]:
        raise ValueError("EVALUATION_USED_DIFFERENT_SOURCE_BYTES")
    return {"reproduction_protocol": "veto-zero-frozen-source-python-v1",
            "input": frozen, "evaluation": outcome,
            "execution_engine": "PYTHON_STANDARD_LIBRARY",
            "independent_market_attestation": False,
            "independent_replication": False,
            "validated_alpha": False,
            "production_trading_enabled": False,
            "analysis_disclosure": "Retrospective exploratory study, no prospective scientific confirmation"}


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description="VETO ZERO frozen-source Python replication: research only")
    cli.add_argument("--archive-dir", required=True)
    cli.add_argument("--out", required=True, help="New report path; never overwrite")
    cli.add_argument("--bootstrap-draws", type=int, default=300)
    args = cli.parse_args(argv)
    try:
        result = reproduce(args.archive_dir, draws=args.bootstrap_draws)
        output = Path(args.out)
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("x", encoding="utf8") as file:
            json.dump(result, file, sort_keys=True, indent=2, allow_nan=False)
            file.write("\n")
        print(json.dumps({"report": str(output),
                          "bars_each": result["input"]["aligned_closed_bars_each"],
                          "four_brier": result["evaluation"]["metrics"]["four"]["brier"],
                          "range_brier": result["evaluation"]["metrics"]["range"]["brier"],
                          "scientifically_validated": False}, indent=2))
        return 0
    except (ValueError, OSError, KeyError, TypeError) as exc:
        print("VETO ZERO frozen replication rejected: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
