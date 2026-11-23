"""VETO ZERO offline, strict chronological risk-forecast evaluation.

Only locally supplied, unverified Binance-shaped OHLCV candles. This is a
retrospective methodology check, NOT prospective evidence or trading alpha.
"""
from __future__ import annotations

import argparse
import json
import math
import random
import statistics
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from veto_intelligence.offline_risk_forecaster import (
    EPOCHS, FEATURES, HOUR_MS, MODEL_VERSION, SYMBOLS,
    _clip, _labeled, _sigmoid, features, fit_model, read_candles, validate_model,
)

MIN_CANDLES = 600
BLOCK_HOURS = 24
BOOTSTRAP_SEED = 20261101


def _fit_range_only(train: list[tuple[list[float], int]]) -> tuple[float, float, tuple[float, float]]:
    """Freeze E2A-style one-feature logistic control using TRAIN data only."""
    vals = [x[1] for x, _ in train]
    mu = statistics.fmean(vals)
    sd = max(1e-4, statistics.pstdev(vals))
    standardized = [_clip((x - mu) / sd, -6, 6) for x in vals]
    rate = statistics.fmean(y for _, y in train)
    w0, w1 = math.log(rate / (1 - rate)), 0.0
    for _ in range(EPOCHS):
        residuals = [_sigmoid(w0 + w1 * x) - y for x, (_, y) in zip(standardized, train)]
        w0 -= .12 * statistics.fmean(residuals)
        w1 -= .12 * (statistics.fmean(e * x for e, x in zip(residuals, standardized)) + .02 * w1)
    return mu, sd, (w0, w1)


def _score_four(model: dict, vector: list[float]) -> float:
    transformed = [1.0] + [
        _clip((vector[k] - model["feature_center"][k]) / model["feature_scale"][k], -6, 6)
        for k in range(FEATURES)
    ]
    return _sigmoid(sum(w * x for w, x in zip(model["weights"], transformed)))


def _score_range(fitted: tuple[float, float, tuple[float, float]], vector: list[float]) -> float:
    center, scale, (w0, w1) = fitted
    return _sigmoid(w0 + w1 * _clip((vector[1] - center) / scale, -6, 6))


def _auc(rows: list[dict], key: str) -> float | None:
    positives = sum(r["event"] for r in rows)
    negatives = len(rows) - positives
    if not positives or not negatives:
        return None
    ranked = sorted(rows, key=lambda r: r[key])
    rank_sum = 0.0
    index = 0
    while index < len(ranked):
        end = index + 1
        while end < len(ranked) and ranked[end][key] == ranked[index][key]:
            end += 1
        rank_sum += sum(r["event"] for r in ranked[index:end]) * (index + 1 + end) / 2
        index = end
    return (rank_sum - positives * (positives + 1) / 2) / (positives * negatives)


def _metrics(rows: list[dict], key: str) -> dict:
    if not rows:
        raise ValueError("EMPTY_EVALUATION_SLICE")
    losses = [(r[key] - r["event"]) ** 2 for r in rows]
    log_losses = [-(r["event"] * math.log(_clip(r[key], 1e-12, 1 - 1e-12)) +
                    (1 - r["event"]) * math.log(_clip(1 - r[key], 1e-12, 1 - 1e-12))) for r in rows]
    bins = []
    for i in range(5):
        selected = [r for r in rows if i / 5 <= r[key] < (i + 1) / 5 or (i == 4 and r[key] == 1)]
        if selected:
            bins.append({"range": [i / 5, (i + 1) / 5], "count": len(selected),
                         "mean_prediction": statistics.fmean(r[key] for r in selected),
                         "observed_rate": statistics.fmean(r["event"] for r in selected)})
    return {"n": len(rows), "events": sum(r["event"] for r in rows),
            "brier": statistics.fmean(losses), "log_loss": statistics.fmean(log_losses),
            "roc_auc": _auc(rows, key), "calibration_bins": bins}


def _paired_block_ci(rows: list[dict], *, draws: int) -> dict:
    """Joint UTC 24-hour block bootstrap; keeps three correlated assets together."""
    timestamps = sorted({r["at"] for r in rows})
    group = {time: [] for time in timestamps}
    for row in rows:
        group[row["at"]].append(row)
    if not timestamps or any(len(group[time]) != len(SYMBOLS) for time in timestamps):
        raise ValueError("UNBALANCED_HOLDOUT_TIME_GROUPS")
    by_time = [statistics.fmean((r["four"] - r["event"]) ** 2 -
                                  (r["range"] - r["event"]) ** 2 for r in group[time])
               for time in timestamps]
    rng = random.Random(BOOTSTRAP_SEED)
    values = []
    for _ in range(draws):
        sampled = []
        while len(sampled) < len(by_time):
            start = rng.randrange(len(by_time))
            sampled.extend(by_time[(start + i) % len(by_time)] for i in range(BLOCK_HOURS))
        values.append(statistics.fmean(sampled[:len(by_time)]))
    values.sort()
    return {"four_minus_range_brier_delta": statistics.fmean(by_time),
            "descriptive_95pct_block_ci": [values[int((draws - 1) * .025)],
                                           values[int((draws - 1) * .975)]],
            "draws": draws, "block_hours": BLOCK_HOURS, "seed": BOOTSTRAP_SEED,
            "synchronized_assets": True, "confirmatory": False}


def evaluate(input_dir: str | Path, *, now: datetime | None = None, draws: int = 300) -> dict:
    if type(draws) is not int or not 100 <= draws <= 2000:
        raise ValueError("BOOTSTRAP_DRAWS_OUT_OF_BOUNDS")
    wall = now or datetime.now(timezone.utc)
    if wall.tzinfo is None or wall.utcoffset() is None:
        raise ValueError("NOW_MUST_BE_TIMEZONE_AWARE")
    snapshots, hashes = {}, {}
    for sym in SYMBOLS:
        bars, digest = read_candles(Path(input_dir) / f"{sym}USDT.json")
        if len(bars) < MIN_CANDLES or any(b.closed_ms > int(wall.timestamp() * 1000) for b in bars):
            raise ValueError("INSUFFICIENT_OR_FUTURE_SOURCE_" + sym)
        snapshots[sym], hashes[sym] = bars, digest
    # Timeline values are ALREADY candle CLOSE times, not opening timestamps.
    # Do not add HOUR_MS again when reporting validation/test as-of.
    times = [b.closed_ms for b in snapshots[SYMBOLS[0]]]
    if any([b.closed_ms for b in snapshots[sym]] != times for sym in SYMBOLS[1:]):
        raise ValueError("INSTRUMENT_TIMELINES_NOT_ALIGNED")
    length = len(times)
    train_end = int(length * .6) - 1
    valid_end = int(length * .8) - 1
    if train_end < 299 or valid_end - train_end < 60 or length - 1 - valid_end < 60:
        raise ValueError("NOT_ENOUGH_CHRONOLOGICAL_SPLIT")
    train = []
    for sym in SYMBOLS:
        train.extend(_labeled(snapshots[sym][:train_end + 1]))
    train_rate = statistics.fmean(y for _, y in train)
    if not .001 < train_rate < .999:
        raise ValueError("TRAINING_EVENT_CLASS_COLLAPSE")
    train_cutoff = datetime.fromtimestamp(times[train_end] / 1000, tz=timezone.utc)
    # Only the prefix is handed to the trainer: even original source archives
    # containing future candles cannot affect model fitting.
    with tempfile.TemporaryDirectory(prefix="veto-zero-eval-") as folder:
        for sym in SYMBOLS:
            original = json.loads((Path(input_dir) / f"{sym}USDT.json").read_text("utf8"))
            Path(folder, f"{sym}USDT.json").write_text(
                json.dumps(original[:train_end + 1], separators=(",", ":")), encoding="utf8")
        model = fit_model(folder, cutoff=train_cutoff, now=train_cutoff)
    validate_model(model)
    range_model = _fit_range_only(train)

    def rows_at(start: int, end: int) -> list[dict]:
        # End is exclusive, each row references the subsequent candle outcome.
        results = []
        for i in range(start, end):
            for sym in SYMBOLS:
                bars = snapshots[sym]
                vector, sigma = features(bars, i)
                y = int(abs(math.log(bars[i + 1].close / bars[i].close)) > 1.5 * sigma)
                results.append({"at": times[i], "symbol": sym, "event": y,
                                "four": _score_four(model, vector),
                                "range": _score_range(range_model, vector),
                                "constant": train_rate})
        return results

    # Purge boundary candle labels: train predicts up to train_end, validation
    # starts one bar later, test starts one bar after validation ends.
    validation = rows_at(train_end + 1, valid_end)
    test = rows_at(valid_end + 1, length - 1)
    cutoff_scores = sorted(r["four"] for r in validation)
    threshold = cutoff_scores[int(.8 * (len(cutoff_scores) - 1))]
    selected = [r for r in test if r["four"] >= threshold]
    other = [r for r in test if r["four"] < threshold]
    metrics = {key: _metrics(test, key) for key in ("constant", "range", "four")}
    by_symbol = {sym: {key: _metrics([r for r in test if r["symbol"] == sym], key)
                       for key in ("range", "four")} for sym in SYMBOLS}
    return {"protocol": "veto-zero-e2a-style-retrospective-v1", "source": "LOCAL_UNATTESTED_BINANCE_FORMAT_1H",
            "research_only": True, "validated_alpha": False, "trading_enabled": False,
            "independently_replicated": False, "future_prospective_samples": 0,
            "inputs_sha256": hashes, "training_model_sha256": model["model_sha256"],
            "event_definition": model["event_definition"], "symbols": list(SYMBOLS),
            "split": {"train_rows": len(train), "validation_rows": len(validation), "test_rows": len(test),
                      "train_last_closed_utc": train_cutoff.isoformat(),
                      "validation_first_asof_utc": datetime.fromtimestamp(times[train_end + 1] / 1000, timezone.utc).isoformat(),
                      "test_first_asof_utc": datetime.fromtimestamp(times[valid_end + 1] / 1000, timezone.utc).isoformat(),
                      "boundary_purge_hours": 1, "training_fit_uses_only_prefix": True},
            "metrics": metrics, "by_symbol": by_symbol,
            "paired_uncertainty": _paired_block_ci(test, draws=draws),
            "risk_selectivity": {"validation_only_threshold": threshold,
                                 "marked": len(selected), "unmarked": len(other),
                                 "marked_events": sum(r["event"] for r in selected),
                                 "unmarked_events": sum(r["event"] for r in other),
                                 "marked_event_rate": statistics.fmean(r["event"] for r in selected) if selected else None,
                                 "unmarked_event_rate": statistics.fmean(r["event"] for r in other) if other else None},
            "caveats": ["Retrospective same-venue correlated crypto data, not independent prospective evidence",
                        "Range-only is a stronger but still limited baseline; no HAR/GARCH benchmark",
                        "Calibration bins are descriptive; selection and overlapping hourly labels can affect uncertainty",
                        "Block bootstrap is descriptive, not confirmatory inference",
                        "No directions, fills, fees, slippage, or trading-profit evidence"]}


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description="VETO ZERO historical holdout evaluation, not live trading")
    cli.add_argument("--input-dir", required=True)
    cli.add_argument("--out", required=True, help="New JSON report file; will not overwrite")
    cli.add_argument("--bootstrap-draws", type=int, default=300)
    args = cli.parse_args(argv)
    try:
        result = evaluate(args.input_dir, draws=args.bootstrap_draws)
        out = Path(args.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("x", encoding="utf8") as stream:
            json.dump(result, stream, indent=2, sort_keys=True, allow_nan=False)
            stream.write("\n")
        print(json.dumps({"report_file": str(out), "test_rows": result["split"]["test_rows"],
                          "model_brier": result["metrics"]["four"]["brier"],
                          "range_brier": result["metrics"]["range"]["brier"],
                          "validated_alpha": False}, indent=2))
        return 0
    except (ValueError, OSError, json.JSONDecodeError) as exc:
        print("VETO ZERO evaluation rejected: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
