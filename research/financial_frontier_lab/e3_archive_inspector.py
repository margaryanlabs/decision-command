"""E3 streaming, offline Binance USD-M diff-depth JSONL archive inspector.

Engineering diagnostic only: no downloads, license validation, independent
review, exchange authenticity guarantee or scientific discovery claim.
"""
import argparse
import hashlib
import json
from pathlib import Path

from research.financial_frontier_lab.e3_binance_futures_depth import (
    BinanceDepthError, apply_diff, from_snapshot,
)


class ArchiveError(ValueError):
    pass


def _sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def inspect_archive(snapshot_path, deltas_path, *, max_events=2_000_000):
    """Reconstruct incrementally; never hold the full JSONL stream in memory.

    Strict local replay is not proof of completeness before/after the sample,
    venue provenance, legal use, or exchange-specific checksum authenticity.
    """
    if type(max_events) is not int or max_events <= 0:
        raise ArchiveError("max_events must be positive")
    paths = [Path(snapshot_path), Path(deltas_path)]
    for path in paths:
        if not path.is_file() or path.is_symlink():
            raise ArchiveError("expected regular local file")
        if path.stat().st_size > 2_000_000_000:
            raise ArchiveError("archive exceeds local safety cap")
    try:
        with paths[0].open("r", encoding="utf-8") as source:
            snapshot = json.load(source)
        state = from_snapshot(snapshot)
    except (ValueError, UnicodeError, BinanceDepthError) as exc:
        raise ArchiveError("invalid snapshot: " + str(exc)) from exc
    seen = 0
    digest = hashlib.sha256()
    try:
        with paths[1].open("rb") as source:
            for raw in source:
                seen += 1
                if seen > max_events:
                    raise ArchiveError("too many events")
                digest.update(raw)
                if not raw.strip():
                    raise ArchiveError("blank JSONL event at line " + str(seen))
                try:
                    event = json.loads(raw)
                    state = apply_diff(state, event)
                except (ValueError, UnicodeError, BinanceDepthError) as exc:
                    raise ArchiveError("invalid delta at line " + str(seen) +
                                       ": " + str(exc)) from exc
    except OSError as exc:
        raise ArchiveError("cannot read archive") from exc
    if not seen:
        raise ArchiveError("no events")
    if not state.bridged:
        raise ArchiveError("no valid snapshot-to-stream bridge")
    return {
        "status": "OFFLINE_ENGINEERING_REPLAY_ONLY",
        "scientific_discovery": False,
        "licensed_archive_verified": False,
        "independent_oos_verified": False,
        "snapshot_sha256": _sha256(paths[0]),
        "delta_jsonl_sha256": digest.hexdigest(),
        "events_seen": seen,
        "events_applied": state.applied,
        "last_update_id": state.last_update_id,
        "best_bid": str(max(state.bids)),
        "best_ask": str(min(state.asks)),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", required=True)
    parser.add_argument("--deltas", required=True)
    parser.add_argument("--max-events", type=int, default=2_000_000)
    args = parser.parse_args()
    try:
        result = inspect_archive(args.snapshot, args.deltas,
                                 max_events=args.max_events)
    except ArchiveError as exc:
        parser.exit(2, "E3 REJECTED: " + str(exc) + "\n")
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
