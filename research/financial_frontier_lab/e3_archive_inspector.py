"""E3 offline research evidence gate: inspect local archived Binance USD-M depth JSONL.

Engineering diagnostic only. Does not download data, authenticate exchange
snapshots, establish legal rights, or claim independent scientific replication.
"""
import argparse
import hashlib
import json
from pathlib import Path

from research.financial_frontier_lab.e3_binance_futures_depth import (
    BinanceDepthError, replay,
)


class ArchiveError(ValueError):
    pass


def inspect_archive(snapshot_path, deltas_path, *, max_events=2_000_000):
    """Read an explicitly supplied snapshot and ordered JSONL delta file.

    Fail closed on malformed lines, missing bridge, broken update chain,
    crossed books, oversized inputs and empty files. File hashes are calculated
    from original bytes; passing this gate is NOT proof of historical completeness.
    """
    paths = [Path(snapshot_path), Path(deltas_path)]
    for path in paths:
        if not path.is_file() or path.is_symlink():
            raise ArchiveError("expected regular local file")
        if path.stat().st_size > 2_000_000_000:
            raise ArchiveError("archive exceeds local safety cap")
    try:
        snapshot = json.loads(paths[0].read_text(encoding="utf-8"))
    except (ValueError, UnicodeError) as exc:
        raise ArchiveError("invalid snapshot JSON") from exc
    events = []
    digest = hashlib.sha256()
    try:
        with paths[1].open("rb") as source:
            for line_number, raw in enumerate(source, 1):
                digest.update(raw)
                if line_number > max_events:
                    raise ArchiveError("too many events")
                if not raw.strip():
                    raise ArchiveError("blank JSONL event")
                events.append(json.loads(raw))
    except (ValueError, UnicodeError) as exc:
        raise ArchiveError("invalid delta JSONL") from exc
    if not events:
        raise ArchiveError("no events")
    try:
        state = replay(snapshot, events)
    except BinanceDepthError as exc:
        raise ArchiveError("reconstruction failed: " + str(exc)) from exc
    return {
        "status": "OFFLINE_ENGINEERING_REPLAY_ONLY",
        "scientific_discovery": False,
        "licensed_archive_verified": False,
        "independent_oos_verified": False,
        "snapshot_sha256": hashlib.sha256(paths[0].read_bytes()).hexdigest(),
        "delta_jsonl_sha256": digest.hexdigest(),
        "events_seen": len(events),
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
    if args.max_events <= 0:
        parser.error("--max-events must be positive")
    try:
        result = inspect_archive(args.snapshot, args.deltas,
                                 max_events=args.max_events)
    except ArchiveError as exc:
        parser.exit(2, "E3 REJECTED: " + str(exc) + "\n")
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
