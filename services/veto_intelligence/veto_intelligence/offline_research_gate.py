"""VETO ZERO: fail-closed publication gate for historical walk-forward evidence.

Validates the four-fold *secondary JS diagnostic*, not a Python model replay.
This is never live trading admission or proof of alpha. An archive can be
supplied to verify the SHA256 manifest and the original Git blob SHA-1 IDs.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from veto_intelligence.offline_reproduce import frozen_source_check

PROTOCOL = "veto-zero-frozen-archive-js-independent-method-crosscheck-20261101"
FOLD_COUNT = 4
TEST_ROWS_PER_FOLD = 288
ASSETS = ("BTC", "ETH", "SOL")
METRICS = ("constant", "range", "four")
HEX40 = re.compile(r"^[0-9a-f]{40}$")
ATOL = 1e-10


def _utc(value: object) -> datetime:
    if not isinstance(value, str):
        raise ValueError("INVALID_REPORT_TIMESTAMP")
    try:
        instant = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("INVALID_REPORT_TIMESTAMP") from exc
    if instant.tzinfo is None or instant.utcoffset() is None or instant.utcoffset().total_seconds() != 0:
        raise ValueError("REPORT_TIMESTAMP_NOT_UTC")
    return instant.astimezone(timezone.utc)


def _number(value: object) -> float:
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError("INVALID_REPORT_SCORE")
    return float(value)


def _score(value: object) -> float:
    number = _number(value)
    if not 0 <= number <= 1:
        raise ValueError("BRIER_OUT_OF_BOUNDS")
    return number


def _near(actual: float, expected: float, *, field: str) -> None:
    if not math.isclose(actual, expected, rel_tol=0, abs_tol=ATOL):
        raise ValueError("INCONSISTENT_" + field)


def git_blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\x00" + data).hexdigest()


def inspect(report: dict, archive_dir: Path | None = None) -> dict:
    if not isinstance(report, dict) or report.get("protocol") != PROTOCOL:
        raise ValueError("UNSUPPORTED_DIAGNOSTIC_PROTOCOL")
    if report.get("source_signed_by_exchange") is not False or report.get("source_read_from_github") is not True:
        raise ValueError("FALSE_SOURCE_PROVENANCE")
    if report.get("validated_alpha") is not False or report.get("trade_execution_enabled") is not False:
        raise ValueError("UNSUPPORTED_ALPHA_OR_TRADING_CLAIM")
    source_ids = report.get("source_git_blobs")
    if not isinstance(source_ids, dict) or set(source_ids) != set(ASSETS) or any(
        not isinstance(x, str) or not HEX40.fullmatch(x) for x in source_ids.values()
    ):
        raise ValueError("INVALID_SOURCE_BLOB_REFERENCE")
    if type(report.get("bar_count_per_asset")) is not int or report["bar_count_per_asset"] < 700:
        raise ValueError("INSUFFICIENT_BARS")
    folds = report.get("folds")
    if not isinstance(folds, list) or len(folds) != FOLD_COUNT:
        raise ValueError("FOUR_DISJOINT_FOLDS_REQUIRED")
    previous_end = None
    total_events = 0
    total_rows = 0
    weighted = {key: 0.0 for key in METRICS}
    winning_folds = 0
    summaries = []
    for n, fold in enumerate(folds, 1):
        if not isinstance(fold, dict) or type(fold.get("fold")) is not int or fold["fold"] != n:
            raise ValueError("UNEXPECTED_FOLD_SEQUENCE")
        if type(fold.get("test_rows")) is not int or fold["test_rows"] != TEST_ROWS_PER_FOLD:
            raise ValueError("FOLD_TEST_SAMPLE_COUNT_MISMATCH")
        if type(fold.get("events")) is not int or not 0 <= fold["events"] <= TEST_ROWS_PER_FOLD:
            raise ValueError("INVALID_FOLD_EVENT_COUNT")
        start, end = _utc(fold.get("test_first_asof_utc")), _utc(fold.get("test_last_target_utc"))
        if (end - start).total_seconds() != 96 * 3600 or (previous_end is not None and start <= previous_end):
            raise ValueError("FOLD_CLOCK_OVERLAP_OR_INCORRECT_DURATION")
        previous_end = end
        scores = fold.get("brier")
        by_asset = fold.get("bySym")
        if not isinstance(scores, dict) or set(scores) != set(METRICS):
            raise ValueError("FOLD_BRIER_METRICS_MISSING")
        if not isinstance(by_asset, dict) or set(by_asset) != set(ASSETS):
            raise ValueError("FOLD_ASSET_COVERAGE_MISSING")
        asset_event_sum = 0
        for symbol in ASSETS:
            asset = by_asset[symbol]
            if not isinstance(asset, dict) or set(asset) != {"four", "range", "events"}:
                raise ValueError("INVALID_FOLD_ASSET_SCORES")
            if type(asset["events"]) is not int or not 0 <= asset["events"] <= 96:
                raise ValueError("INVALID_FOLD_ASSET_EVENTS")
            asset_event_sum += asset["events"]
            _score(asset["four"])
            _score(asset["range"])
        if asset_event_sum != fold["events"]:
            raise ValueError("INCONSISTENT_FOLD_EVENTS")
        for key in METRICS:
            value = _score(scores[key])
            weighted[key] += value * TEST_ROWS_PER_FOLD
            if key in ("four", "range"):
                _near(value, sum(by_asset[s][key] for s in ASSETS) / len(ASSETS), field="FOLD_ASSET_BRIER")
        delta = scores["four"] - scores["range"]
        _near(_number(fold.get("four_minus_range")), delta, field="FOLD_BRIER_DELTA")
        winning_folds += delta < 0
        total_events += fold["events"]
        total_rows += TEST_ROWS_PER_FOLD
        summaries.append({"fold": n, "events": fold["events"],
                          "four_minus_range_brier": delta, "four_better": delta < 0})
    pool = report.get("pooled")
    if not isinstance(pool, dict) or type(pool.get("test_rows")) is not int or pool["test_rows"] != total_rows:
        raise ValueError("POOLED_SAMPLE_MISMATCH")
    if type(pool.get("events")) is not int or pool["events"] != total_events:
        raise ValueError("POOLED_EVENT_MISMATCH")
    if type(pool.get("four_better_folds")) is not int or pool["four_better_folds"] != winning_folds:
        raise ValueError("POOLED_FOLD_WIN_COUNT_MISMATCH")
    if not isinstance(pool.get("brier"), dict) or set(pool["brier"]) != set(METRICS):
        raise ValueError("POOLED_BASELINES_MISSING")
    for key in METRICS:
        _near(_score(pool["brier"][key]), weighted[key] / total_rows, field="POOLED_BRIER")
    delta = pool["brier"]["four"] - pool["brier"]["range"]
    _near(_number(pool.get("four_minus_range")), delta, field="POOLED_BRIER_DELTA")
    source = None
    if archive_dir is not None:
        source = frozen_source_check(archive_dir)
        if source["aligned_closed_bars_each"] != report["bar_count_per_asset"]:
            raise ValueError("DIAGNOSTIC_ARCHIVE_ROW_COUNT_MISMATCH")
        archive_first = _utc(source["first_open_utc"])
        archive_last_close = _utc(source["last_close_utc"])
        if any(_utc(f["test_first_asof_utc"]) < archive_first or
               _utc(f["test_last_target_utc"]) > archive_last_close for f in folds):
            raise ValueError("DIAGNOSTIC_FOLD_OUTSIDE_FROZEN_ARCHIVE")
        for symbol in ASSETS:
            actual = git_blob_sha((archive_dir / (symbol + "USDT.json")).read_bytes())
            if actual != source_ids[symbol]:
                raise ValueError("DIAGNOSTIC_GIT_BLOB_MISMATCH_" + symbol)
    return {
        "gate": "VETO_ZERO_RESEARCH_GOVERNANCE_V1",
        "diagnostic_integrity": "VERIFIED_AGAINST_LOCAL_ARCHIVE" if source is not None else "SELF_CONSISTENT_ONLY",
        "source_attestation": "NONE",
        "execution": "SECONDARY_JS_RETROSPECTIVE_REPORT_NOT_REAL_PYTHON_REPLAY",
        "tested_asset_hours": total_rows, "large_move_events": total_events,
        "four_better_than_range_folds": winning_folds,
        "fold_count": FOLD_COUNT, "model_brier": pool["brier"]["four"],
        "range_brier": pool["brier"]["range"],
        "four_minus_range_brier": delta,
        "folds": summaries,
        "verdict": "NO_STABLE_INCREMENTAL_EDGE" if winning_folds < FOLD_COUNT else "REQUIRES_INDEPENDENT_FORWARD_REPLICATION",
        "validated_alpha": False, "independent_replication": False,
        "trading_admission": "DENIED", "model_promotion_allowed": False,
        "external_prospective_evidence": False,
        "reason": "One venue, correlated assets, retrospective folds; no independent prospective market validation",
        "archived_source_checked": source is not None,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="VETO ZERO: no-alpha publication gate for retrospective evidence")
    parser.add_argument("--diagnostic", required=True)
    parser.add_argument("--archive-dir", help="Original frozen candle directory; strongly recommended")
    parser.add_argument("--out", required=True, help="New JSON output path; will not overwrite")
    args = parser.parse_args(argv)
    try:
        report = json.loads(Path(args.diagnostic).read_text("utf8"))
        result = inspect(report, Path(args.archive_dir) if args.archive_dir else None)
        dest = Path(args.out)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open("x", encoding="utf8") as file:
            json.dump(result, file, sort_keys=True, indent=2, allow_nan=False)
            file.write("\n")
        print(json.dumps(result, sort_keys=True, indent=2))
        return 0
    except (ValueError, OSError, KeyError, TypeError, json.JSONDecodeError) as exc:
        print("VETO ZERO governance rejected: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
