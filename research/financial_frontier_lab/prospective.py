"""Financial Frontier v1.1 — single frozen prospective E1a holdout.

The current local machine's clock and SHA256 plan are NOT an external timestamp
attestation. To establish that this was frozen before observing future bars,
independently timestamp the immutable preregistration record outside the lab.
A prospective single-venue holdout is not independent replication or market alpha.

All calculations offline and research-only. Zero LLM/network/trade operations.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
from statistics import mean
import time

from .engine import (
    HYPOTHESIS_ID, PROTOCOL, _dataset, _delta_ci, _predict,
    canonical, digest, read_bars,
)
from .source_archive import freeze_source
from . import engine as frozen_engine

BAR_MS = 900_000
DAY_MS = 86_400_000
VERSION = "financial-frontier-prospective-e1a-v1.1"
SYMBOLS = frozenset(("BTCUSDT", "ETHUSDT", "SOLUSDT"))


def _now(ms: int | None) -> int:
    value = ms if ms is not None else int(time.time() * 1000)
    if type(value) is not int or value < 1_500_000_000_000:
        raise ValueError("Requires a valid contemporary UTC time")
    return value


def _hash_ok(value: object) -> bool:
    return isinstance(value, str) and len(value) == 64 and all(c in "0123456789abcdef" for c in value)


def _sealed(path: Path) -> dict:
    if not path.is_file() or path.is_symlink() or path.stat().st_size > 12_000:
        raise ValueError("No valid, bounded preregistration document")
    record = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(record, dict) or not _hash_ok(record.get("planSha256")):
        raise ValueError("Invalid frozen preregistration")
    plan = {k: v for k, v in record.items() if k != "planSha256"}
    if digest(plan) != record["planSha256"] or path.stem != record["planSha256"]:
        raise ValueError("Tampered or renamed preregistration")
    if (record.get("schema") != VERSION or
            record.get("hypothesisId") != HYPOTHESIS_ID or
            record.get("protocolSha256") != digest(PROTOCOL) or
            record.get("implementationSha256") != hashlib.sha256(Path(frozen_engine.__file__).read_bytes()).hexdigest() or
            record.get("status") != "LOCAL_PREREGISTRATION_NOT_EXTERNAL_TIMESTAMPED" or
            record.get("scientificAuthority") != "RESEARCH_ONLY" or
            record.get("productionAdmission") != "BLOCKED" or
            record.get("independentReplication") is not False or
            record.get("symbol") not in SYMBOLS or
            record.get("venue") != "BINANCE_USDM" or
            record.get("holdoutObservationBars") not in (96, 192) or
            not _hash_ok(record.get("trainingDataSha256")) or
            type(record.get("frozenAtMs")) is not int or
            type(record.get("trainingLastOpenMs")) is not int or
            type(record.get("holdoutStartOpenMs")) is not int):
        raise ValueError("Unapproved prospective scientific plan")
    if (record["holdoutStartOpenMs"] % BAR_MS or
            record["holdoutStartOpenMs"] < record["frozenAtMs"] + DAY_MS or
            record["holdoutStartOpenMs"] <= record["trainingLastOpenMs"] + BAR_MS or
            record["trainingLastOpenMs"] + BAR_MS > record["frozenAtMs"]):
        raise ValueError("Invalid preregistration time or holdout boundary")
    return record


def freeze_plan(home: Path, *, symbol: str, holdout_bars: int = 96,
                now_ms: int | None = None) -> dict:
    """Fix frozen input, target start, test length and known algorithm BEFORE data."""
    observed = _now(now_ms)
    if symbol not in SYMBOLS or type(holdout_bars) is not int or holdout_bars not in (96, 192):
        raise ValueError("Expected BTC/ETH/SOL and exactly 96 or 192 holdout observation bars")
    raw = home / f"binance_futures_{symbol}_15m.csv"
    receipt_path = home / f"binance_futures_{symbol}_15m.receipt.json"
    if receipt_path.is_symlink() or not receipt_path.is_file() or receipt_path.stat().st_size > 10_000:
        raise ValueError("Training data source receipt missing")
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    bars, sha = read_bars(raw)
    if (receipt.get("venue") != "BINANCE_USDM" or receipt.get("symbol") != symbol or
            receipt.get("csv") != raw.name or receipt.get("csv_sha256") != sha or
            receipt.get("data_kind") != "PUBLIC_USDM_15M_CLOSED_KLINES_NOT_HISTORICAL_L2" or
            receipt.get("source") != "https://fapi.binance.com/fapi/v1/klines"):
        raise ValueError("Invalid training acquisition source")
    if not 900 <= len(bars) <= 1000:
        raise ValueError("Freeze requires 900..1000 contiguous closed historical bars")
    train_close = bars[-1].open_ms + BAR_MS
    if not train_close <= observed < train_close + 2 * 60 * 60_000:
        raise ValueError("Prospective training input must be closed and fresh (<2h)")
    if (type(receipt.get("fetched_at_ms")) is not int or
            not train_close <= receipt["fetched_at_ms"] <= observed + 60_000):
        raise ValueError("Training receipt timestamp inconsistent with freeze")
    archive = freeze_source(home, symbol, sha)
    if not archive["rawFileArchived"]:
        raise ValueError("Training input could not be archived")
    holdout_start = ((observed + DAY_MS + BAR_MS - 1) // BAR_MS) * BAR_MS
    plan = {
        "schema": VERSION,
        "hypothesisId": HYPOTHESIS_ID,
        "protocolSha256": digest(PROTOCOL),
        "implementationSha256": hashlib.sha256(Path(frozen_engine.__file__).read_bytes()).hexdigest(),
        "venue": "BINANCE_USDM",
        "symbol": symbol,
        "trainingDataSha256": sha,
        "trainingLastOpenMs": bars[-1].open_ms,
        "trainingClosedBars": len(bars),
        "frozenAtMs": observed,
        "holdoutStartOpenMs": holdout_start,
        "holdoutObservationBars": holdout_bars,
        "label": "NEXT_15M_ABS_RETURN_GT_1_5X_TRAILING_RMS",
        "primaryMetric": "DELTA_EXTENDED_MINUS_BASELINE_BRIER_LOWER_IS_BETTER",
        "frozenFeatureProtocol": "E1A_CURRENT_TAKER_FLOW_VS_VOLATILITY_BASELINE",
        "statistics": "DESCRIPTIVE_8_BAR_BOOTSTRAP_NOT_MULTIPLE_TEST_ADJUSTED",
        "status": "LOCAL_PREREGISTRATION_NOT_EXTERNAL_TIMESTAMPED",
        "scientificAuthority": "RESEARCH_ONLY",
        "independentReplication": False,
        "productionAdmission": "BLOCKED",
    }
    plan["planSha256"] = digest(plan)
    directory = home / "preregistrations"
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / (plan["planSha256"] + ".json")
    if target.exists() or target.is_symlink():
        if _sealed(target) != plan:
            raise ValueError("Preregistration identity conflict")
        repeated = True
    else:
        with target.open("x", encoding="utf-8") as output:
            output.write(json.dumps(plan, sort_keys=True, indent=2, ensure_ascii=False) + "\n")
        repeated = False
    return {
        "status": "LOCAL_PLAN_FROZEN_NO_FUTURE_LABELS_OBSERVED",
        "planSha256": plan["planSha256"],
        "path": str(target),
        "holdoutStartOpenMs": holdout_start,
        "holdoutBars": holdout_bars,
        "idempotent": repeated,
        "externalTimestampAttested": False,
        "tradeAuthority": "BLOCKED",
    }


def evaluate_holdout(home: Path, *, plan_id: str, future_csv: Path,
                     now_ms: int | None = None) -> dict:
    """Evaluate exactly one plan after its wholly future holdout has closed."""
    observed = _now(now_ms)
    if not _hash_ok(plan_id):
        raise ValueError("Plan id must be a content-addressed SHA256")
    plan = _sealed(home / "preregistrations" / (plan_id + ".json"))
    cutoff = plan["holdoutStartOpenMs"] + (plan["holdoutObservationBars"] + 1) * BAR_MS
    if observed < cutoff:
        raise ValueError("Prospective labels are not yet observable; wait until future closes")
    if future_csv.is_symlink() or not future_csv.is_file() or future_csv.stat().st_size > 6_000_000:
        raise ValueError("Missing or oversized prospective future source")
    future, future_sha = read_bars(future_csv, min_bars=2)
    expected_first = plan["trainingLastOpenMs"] + BAR_MS
    expected_last = plan["holdoutStartOpenMs"] + plan["holdoutObservationBars"] * BAR_MS
    if future[0].open_ms != expected_first or future[-1].open_ms != expected_last:
        raise ValueError("Prospective future data does not match frozen time boundaries")
    if future[-1].open_ms + BAR_MS > observed:
        raise ValueError("Unclosed prospective label bar")
    past_file = home / "datasets" / (plan["trainingDataSha256"] + ".csv")
    if past_file.is_symlink() or not past_file.is_file():
        raise ValueError("Frozen training dataset unavailable; cannot retrain")
    train_bars, old_sha = read_bars(past_file)
    if (old_sha != plan["trainingDataSha256"] or
            len(train_bars) != plan["trainingClosedBars"] or
            train_bars[-1].open_ms != plan["trainingLastOpenMs"]):
        raise ValueError("Preregistered training sample is no longer identical")
    combined = train_bars + future
    expected = [b.open_ms for b in combined]
    if any(b - a != BAR_MS for a, b in zip(expected, expected[1:])):
        raise ValueError("Prospective market windows are missing timestamps")
    all_rows = _dataset(combined)
    train_cutoff = plan["trainingLastOpenMs"] + BAR_MS
    train_rows = [row for row in all_rows
                  if row["label_available_at"] <= train_cutoff]
    test_rows = [row for row in all_rows
                 if plan["holdoutStartOpenMs"] <= row["timestamp"] <
                    plan["holdoutStartOpenMs"] + plan["holdoutObservationBars"] * BAR_MS]
    if (len(train_rows) < 100 or len(test_rows) != plan["holdoutObservationBars"] or
            max(row["label_available_at"] for row in train_rows) >=
            min(row["available_at"] for row in test_rows)):
        raise ValueError("Insufficient frozen training or holdout label leakage")
    y = [row["y"] for row in test_rows]
    baseline = _predict(train_rows, test_rows, feature_key="x_base")
    extended = _predict(train_rows, test_rows, feature_key="x_extended")
    loss_a = [(p - actual) ** 2 for p, actual in zip(baseline, y)]
    loss_b = [(p - actual) ** 2 for p, actual in zip(extended, y)]
    paired = [b - a for a, b in zip(loss_a, loss_b)]
    ci = _delta_ci(paired)
    result = {
        "schema": "financial-frontier-e1a-prospective-result-v1.1",
        "planSha256": plan_id,
        "trainingDataSha256": old_sha,
        "futureDataSha256": future_sha,
        "venue": "BINANCE_USDM",
        "symbol": plan["symbol"],
        "frozenAtMs": plan["frozenAtMs"],
        "holdoutStartOpenMs": plan["holdoutStartOpenMs"],
        "evaluatedAfterMs": observed,
        "observations": len(test_rows),
        "positiveLabels": sum(y),
        "brierBaseline": mean(loss_a),
        "brierExtended": mean(loss_b),
        "deltaExtendedMinusBaseline": mean(paired),
        "descriptiveBlockBootstrap95Pct": ci,
        "intervalIncludesZero": ci[0] <= 0 <= ci[1],
        "status": "PROSPECTIVE_SINGLE_HOLDOUT_EXPLORATORY_NOT_INDEPENDENTLY_REPLICATED",
        "externalTimestampAttested": False,
        "sourceAuthenticityVerified": False,
        "multipleTestingControlled": False,
        "independentReplication": False,
        "scientificDiscoveries": [],
        "productionAdmission": "BLOCKED",
        "researchAuthority": "RESEARCH_ONLY",
    }
    result["resultSha256"] = digest(result)

    # Preserve every frozen FUTURE raw input, not only its SHA256 summary.
    # Prospective segments may be <250 bars; the generic historical archiver
    # deliberately rejects those. Here the complete segment was validated
    # independently with exact time bounds, label closure and market continuity.
    raw_archive = home / "prospective-datasets"
    if raw_archive.is_symlink():
        raise ValueError("Untrusted prospective raw data archive")
    raw_archive.mkdir(parents=True, exist_ok=True)
    saved_future = raw_archive / (future_sha + ".csv")
    if saved_future.is_symlink():
        raise ValueError("Untrusted prospective evidence path")
    if len(list(raw_archive.glob("*.csv"))) >= 50 and not saved_future.is_file():
        raise ValueError("Prospective archive quota reached; review retention")
    future_bytes = future_csv.read_bytes()
    if hashlib.sha256(future_bytes).hexdigest() != future_sha:
        raise ValueError("Future data changed during evaluation")
    if saved_future.exists():
        if hashlib.sha256(saved_future.read_bytes()).hexdigest() != future_sha:
            raise ValueError("Prospective archive changed after freezing")
    else:
        with saved_future.open("xb") as out:
            out.write(future_bytes)
    directory = home / "prospective-results"
    directory.mkdir(parents=True, exist_ok=True)
    file = directory / (plan_id + ".json")
    if file.exists() or file.is_symlink():
        stored = json.loads(file.read_text(encoding="utf-8"))
        # Single evaluation per frozen plan. A later future revision cannot
        # silently replace an earlier outcome.
        if stored.get("resultSha256") != digest({k: v for k, v in stored.items() if k != "resultSha256"}):
            raise ValueError("Previously saved prospective result was modified")
        if stored["futureDataSha256"] != future_sha:
            raise ValueError("Cannot repeatedly select alternative future holdout sources")
        stable = {k: v for k, v in result.items()
                  if k not in ("resultSha256", "evaluatedAfterMs")}
        previous = {k: v for k, v in stored.items()
                    if k not in ("resultSha256", "evaluatedAfterMs")}
        if canonical(stable) != canonical(previous):
            raise ValueError("Deterministic future result no longer matches original report")
        return {**stored, "idempotentReplay": True}
    with file.open("x", encoding="utf-8") as output:
        output.write(json.dumps(result, sort_keys=True, indent=2, ensure_ascii=False) + "\n")
    return {**result, "idempotentReplay": False}
