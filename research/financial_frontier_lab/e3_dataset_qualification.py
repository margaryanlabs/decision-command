"""E3 dataset qualification: deterministic offline multi-archive quality registry.

Requires operator-provided local files. This is NOT an exchange download,
license clearance, proof of full historical coverage, or scientific replication.
"""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

from research.financial_frontier_lab.e3_archive_inspector import (
    ArchiveError, inspect_archive,
)


class QualificationError(ValueError):
    pass


def _utc(value):
    if not isinstance(value, str):
        raise QualificationError("timestamp must be ISO-8601 UTC")
    try:
        result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise QualificationError("invalid timestamp") from exc
    if result.tzinfo is None or result.utcoffset().total_seconds() != 0:
        raise QualificationError("timestamps must have UTC offset")
    return result.astimezone(timezone.utc)


def qualify(catalog):
    if not isinstance(catalog, list) or not catalog:
        raise QualificationError("catalog must contain datasets")
    results = []
    unique = set()
    for i, item in enumerate(catalog):
        if not isinstance(item, dict):
            raise QualificationError("dataset must be object")
        name = item.get("dataset_id")
        venue = item.get("venue")
        instrument = item.get("instrument")
        if not all(isinstance(x, str) and x.strip() for x in (name, venue, instrument)):
            raise QualificationError("missing dataset identity")
        if name in unique:
            raise QualificationError("duplicate dataset_id")
        unique.add(name)
        start, end = _utc(item.get("start_utc")), _utc(item.get("end_utc"))
        if start >= end:
            raise QualificationError("invalid interval")
        entry = {"dataset_id": name, "venue": venue, "instrument": instrument,
                 "start_utc": start.isoformat(), "end_utc": end.isoformat(),
                 "qualified_for_research": False,
                 "historical_completeness_verified": False,
                 "licensed_use_verified": False,
                 "independent_replication_verified": False}
        try:
            report = inspect_archive(item.get("snapshot_path"),
                                     item.get("deltas_path"))
            entry.update({"engineering_replay": "PASS",
                          "archive_report": report})
        except (ArchiveError, TypeError, ValueError, OSError) as exc:
            entry.update({"engineering_replay": "FAIL",
                          "reason": str(exc)})
        results.append(entry)
    return {"schema": "financial-frontier-e3-quality-v1",
            "status": "ENGINEERING_DIAGNOSTIC_NOT_SCIENTIFIC_EVIDENCE",
            "datasets": results,
            "engineering_pass": sum(x["engineering_replay"] == "PASS" for x in results),
            "engineering_fail": sum(x["engineering_replay"] == "FAIL" for x in results),
            "qualified_for_research": 0,
            "verified_discoveries": 0}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", required=True, help="local JSON array of dataset entries")
    parser.add_argument("--output", required=True, help="destination JSON report")
    args = parser.parse_args()
    catalog = json.loads(Path(args.catalog).read_text(encoding="utf-8"))
    report = qualify(catalog)
    Path(args.output).write_text(json.dumps(report, indent=2, sort_keys=True) + "\n",
                                 encoding="utf-8")
    print(json.dumps({"engineering_pass": report["engineering_pass"],
                      "engineering_fail": report["engineering_fail"],
                      "qualified_for_research": 0}, sort_keys=True))


if __name__ == "__main__":
    main()
