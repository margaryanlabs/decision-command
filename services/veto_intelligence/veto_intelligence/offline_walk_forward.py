"""VETO ZERO expanding walk-forward falsification with four disjoint test windows.

Offline retrospective evidence only. Models refit on the prefix *before* each
window; no test labels influence models, metrics or threshold selection.
Public candle archives are not independently exchange attested.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from veto_intelligence.offline_risk_evaluation import (
    _fit_range_only, _metrics, _score_four, _score_range,
)
from veto_intelligence.offline_risk_forecaster import (
    HOUR_MS, SYMBOLS, _labeled, features, fit_model, read_candles, validate_model,
)

MIN_BARS = 700
TRAIN_END_FIRST = 299
PURGE_ASOF_BARS = 1
FOLD_TEST_HOURS = 96
FOLD_COUNT = 4


def walk_forward(directory: str | Path, *, now: datetime | None = None) -> dict:
    wall = now or datetime.now(timezone.utc)
    if wall.tzinfo is None or wall.utcoffset() is None:
        raise ValueError("AWARE_CLOCK_REQUIRED")
    barsets: dict[str, list] = {}
    digests: dict[str, str] = {}
    for symbol in SYMBOLS:
        candles, h = read_candles(Path(directory) / f"{symbol}USDT.json")
        if len(candles) < MIN_BARS or candles[-1].closed_ms > int(wall.timestamp() * 1000):
            raise ValueError("INSUFFICIENT_OR_FUTURE_SOURCE_" + symbol)
        barsets[symbol], digests[symbol] = candles, h
    timeline = [bar.open_ms for bar in barsets[SYMBOLS[0]]]
    if any([bar.open_ms for bar in barsets[symbol]] != timeline for symbol in SYMBOLS[1:]):
        raise ValueError("INSTRUMENT_TIMELINES_NOT_ALIGNED")
    n = len(timeline)
    step = (n - 1 - FOLD_TEST_HOURS - (TRAIN_END_FIRST + 2)) // (FOLD_COUNT - 1)
    if step < FOLD_TEST_HOURS + 1:
        raise ValueError("INSUFFICIENT_NONOVERLAPPING_WINDOWS")
    folds = []
    all_holdout: list[dict] = []
    previous_test_end = -1
    for fold_no in range(FOLD_COUNT):
        train_end = TRAIN_END_FIRST + step * fold_no
        start = train_end + PURGE_ASOF_BARS + 1
        stop = start + FOLD_TEST_HOURS  # exclusive; last label is at stop
        if start <= previous_test_end or stop >= n:
            raise ValueError("FOLD_LEAK_OR_OUT_OF_RANGE")
        previous_test_end = stop - 1
        train = []
        for symbol in SYMBOLS:
            train.extend(_labeled(barsets[symbol][:train_end + 1]))
        with tempfile.TemporaryDirectory(prefix="veto-zero-forward-") as folder:
            for symbol in SYMBOLS:
                original = json.loads((Path(directory) / f"{symbol}USDT.json").read_text("utf8"))
                Path(folder, f"{symbol}USDT.json").write_text(
                    json.dumps(original[:train_end + 1], separators=(",", ":")), encoding="utf8"
                )
            train_clock = datetime.fromtimestamp(barsets[SYMBOLS[0]][train_end].closed_ms / 1000, timezone.utc)
            model = fit_model(folder, cutoff=train_clock, now=train_clock)
        validate_model(model)
        rng = _fit_range_only(train)
        base = model["training_event_rate"]
        rows = []
        for index in range(start, stop):
            for symbol in SYMBOLS:
                bars = barsets[symbol]
                x, sigma = features(bars, index)
                label = int(abs(math.log(bars[index + 1].close / bars[index].close)) > 1.5 * sigma)
                rows.append({"at": timeline[index], "symbol": symbol, "event": label,
                             "four": _score_four(model, x), "range": _score_range(rng, x),
                             "constant": base})
        scored = {key: _metrics(rows, key) for key in ("constant", "range", "four")}
        fold = {"fold": fold_no + 1,
                "train_last_closed_utc": train_clock.isoformat(),
                "test_first_asof_utc": datetime.fromtimestamp((timeline[start] + HOUR_MS) / 1000, timezone.utc).isoformat(),
                "test_last_target_closed_utc": datetime.fromtimestamp((timeline[stop - 1] + 2 * HOUR_MS) / 1000, timezone.utc).isoformat(),
                "train_examples": model["training_examples"], "test_rows": len(rows),
                "test_events": scored["four"]["events"],
                "model_sha256": model["model_sha256"],
                "brier": {key: scored[key]["brier"] for key in scored},
                "four_minus_range_brier": scored["four"]["brier"] - scored["range"]["brier"],
                "per_symbol": {symbol: {**{key: _metrics([row for row in rows if row["symbol"] == symbol], key)["brier"]
                                       for key in ("range", "four")},
                                       "events": sum(row["event"] for row in rows if row["symbol"] == symbol)}
                               for symbol in SYMBOLS},
                "training_uses_future_outcomes": False, "prospective_test": False}
        folds.append(fold)
        all_holdout.extend(rows)
    metrics = {key: _metrics(all_holdout, key) for key in ("constant", "range", "four")}
    wins = sum(fold["four_minus_range_brier"] < 0 for fold in folds)
    return {"protocol": "veto-zero-expanding-walkforward-4x96h-v1",
            "research_only": True, "validated_alpha": False, "trading_enabled": False,
            "independent_replication": False, "prospective_events": 0,
            "source_attested": False, "input_sha256": digests,
            "folds": folds, "pooled_test": metrics,
            "four_better_than_range_folds": wins, "four_worse_or_equal_folds": FOLD_COUNT - wins,
            "four_minus_range_pooled_brier": metrics["four"]["brier"] - metrics["range"]["brier"],
            "disjoint_test_windows": True, "fixed_fold_count": FOLD_COUNT,
            "frozen_test_hours_per_fold": FOLD_TEST_HOURS,
            "conclusion": "RETROSPECTIVE_DESCRIPTIVE_NO_PREDECLARED_ALPHA_OR_TRADING_CLAIM",
            "caveats": ["All folds draw from one same-venue historical archive and 3 correlated assets.",
                        "Expanding training incorporates previously tested periods in later fold fits; no leak into each fold's own future test.",
                        "No pre-registered new independent forward cohort, independent timestamps, fees or execution costs.",
                        "Pooled intervals not independently replicated; models and features selected during prior exploratory research."]}


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description="VETO ZERO four-fold expanding retrospective validation")
    cli.add_argument("--input-dir", required=True)
    cli.add_argument("--out", required=True)
    args = cli.parse_args(argv)
    try:
        result = walk_forward(args.input_dir)
        path = Path(args.out)
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("x", encoding="utf8") as output:
            json.dump(result, output, indent=2, sort_keys=True, allow_nan=False)
            output.write("\n")
        print(json.dumps({"report": str(path), "folds": len(result["folds"]),
                          "pooled_brier": {k: v["brier"] for k,v in result["pooled_test"].items()},
                          "scientifically_validated": False}, indent=2))
        return 0
    except (ValueError, OSError, TypeError, json.JSONDecodeError) as exc:
        print("VETO ZERO walk-forward rejected: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
