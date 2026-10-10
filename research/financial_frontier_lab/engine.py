"""Research-only, deterministic, point-in-time OHLCV experiment and audit registry.

E1a concerns a taker-flow proxy. It is NOT the direct historical-L2 E1 test.
No production imports, network in experiment functions, trading or execution.
"""
from __future__ import annotations

import csv
import hashlib
import json
import math
import random
import sqlite3
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean

VERSION = "financial-frontier-lab-e1a-v1"
HYPOTHESIS_ID = "FF-E1A-20261010"
PROTOCOL = {
    "hypothesis": HYPOTHESIS_ID,
    "target": "next_15m_abs_log_return_gt_1_5x_32_bar_rms",
    "question": "Does signed taker-flow proxy add OOS probability information beyond volatility/return?",
    "null": "incremental_out_of_sample_brier_improvement_is_zero",
    "feature_observed_at": "bar_close",
    "label_observed_at": "next_bar_close",
    "baseline": ["abs_return_over_rms", "rms"],
    "extended_extra": ["abs_taker_imbalance", "signed_taker_imbalance"],
    "training_fraction": 0.60,
    "buffer_fraction": 0.20,
    "purge_rows": 1,
    "lookback": 32,
    "gradient_steps": 600,
    "learning_rate": 0.08,
    "ridge": 0.02,
    "bootstrap_repeats": 250,
    "bootstrap_block": 8,
    "seed": 1319,
}


def canonical(value: object) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def digest(value: object) -> str:
    return hashlib.sha256(canonical(value)).hexdigest()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass(frozen=True)
class Bar:
    open_ms: int
    open: float
    high: float
    low: float
    close: float
    volume: float
    taker_buy_base: float


def read_bars(path: Path, *, interval_ms: int = 900_000, min_bars: int = 250) -> tuple[list[Bar], str]:
    raw = path.read_bytes()
    with path.open(newline="", encoding="utf-8") as file:
        reader = csv.DictReader(file)
        required = set(Bar.__dataclass_fields__)
        if not reader.fieldnames or not required.issubset(reader.fieldnames):
            raise ValueError(f"Missing market-data CSV columns: {required - set(reader.fieldnames or [])}")
        bars = [Bar(int(row["open_ms"]), *(float(row[key]) for key in (
            "open", "high", "low", "close", "volume", "taker_buy_base"))) for row in reader]
    if len(bars) < min_bars or min_bars < 2:
        raise ValueError("Insufficient continuous closed 15m bars for requested protocol")
    for i, b in enumerate(bars):
        if b.open_ms < 0 or b.open_ms % interval_ms:
            raise ValueError("Invalid/alignment-broken timestamp")
        if not all(math.isfinite(x) for x in (b.open, b.high, b.low, b.close, b.volume, b.taker_buy_base)):
            raise ValueError("Non-finite market data")
        if min(b.open, b.low, b.close, b.high) <= 0 or not (b.low <= min(b.open, b.close) <= max(b.open, b.close) <= b.high):
            raise ValueError("Invalid OHLC bar")
        if b.volume <= 0 or not (0 <= b.taker_buy_base <= b.volume * (1 + 1e-9)):
            raise ValueError("Invalid volume/taker volume")
        if i and b.open_ms - bars[i - 1].open_ms != interval_ms:
            raise ValueError("Missing, duplicated or unordered bar: strict continuity required")
    return bars, hashlib.sha256(raw).hexdigest()


def _dataset(bars: list[Bar]) -> list[dict]:
    returns = [0.0] + [math.log(bars[i].close / bars[i - 1].close) for i in range(1, len(bars))]
    items = []
    for i in range(33, len(bars) - 1):
        rms = math.sqrt(mean(returns[j] ** 2 for j in range(i - 31, i + 1)))
        if rms < 1e-12:
            raise ValueError("Zero historical volatility; stop instead of dividing")
        imbalance = 2.0 * bars[i].taker_buy_base / bars[i].volume - 1.0
        items.append({
            "timestamp": bars[i].open_ms,
            "available_at": bars[i].open_ms + 900_000,
            "label_available_at": bars[i + 1].open_ms + 900_000,
            "x_base": [min(50.0, abs(returns[i]) / rms), rms],
            "x_extended": [min(50.0, abs(returns[i]) / rms), rms, abs(imbalance), imbalance],
            "y": int(abs(returns[i + 1]) > 1.5 * rms),
        })
    return items


def _predict(train: list[dict], test: list[dict], *, feature_key: str) -> list[float]:
    n = len(train)
    d = len(train[0][feature_key])
    center = [mean(row[feature_key][j] for row in train) for j in range(d)]
    scale = [math.sqrt(mean((row[feature_key][j] - center[j]) ** 2 for row in train)) or 1.0 for j in range(d)]
    tx = [[(row[feature_key][j] - center[j]) / scale[j] for j in range(d)] for row in train]
    weights = [0.0] * (d + 1)
    for _ in range(PROTOCOL["gradient_steps"]):
        grad = [0.0] * (d + 1)
        for row, x in zip(train, tx):
            z = max(-30.0, min(30.0, weights[0] + sum(weights[j + 1] * x[j] for j in range(d))))
            error = (1.0 / (1.0 + math.exp(-z))) - row["y"]
            grad[0] += error
            for j in range(d):
                grad[j + 1] += error * x[j]
        weights[0] -= PROTOCOL["learning_rate"] * grad[0] / n
        for j in range(d):
            weights[j + 1] -= PROTOCOL["learning_rate"] * (grad[j + 1] / n + PROTOCOL["ridge"] * weights[j + 1])
    predictions = []
    for row in test:
        x = [(row[feature_key][j] - center[j]) / scale[j] for j in range(d)]
        z = max(-30.0, min(30.0, weights[0] + sum(weights[j + 1] * x[j] for j in range(d))))
        predictions.append(1.0 / (1.0 + math.exp(-z)))
    return predictions


def _delta_ci(differences: list[float]) -> list[float]:
    rng = random.Random(PROTOCOL["seed"])
    n = len(differences)
    width = min(PROTOCOL["bootstrap_block"], n)
    estimates = []
    for _ in range(PROTOCOL["bootstrap_repeats"]):
        sample = []
        while len(sample) < n:
            begin = rng.randrange(n)
            sample.extend(differences[(begin + k) % n] for k in range(width))
        estimates.append(mean(sample[:n]))
    estimates.sort()
    return [estimates[int(0.025 * len(estimates))], estimates[int(0.975 * len(estimates)) - 1]]


def run_e1a(bars: list[Bar], *, data_sha256: str, source: str) -> dict:
    if not source or not data_sha256 or len(data_sha256) != 64:
        raise ValueError("Source identification and sha256 required")
    # The split is frozen; this run is exploratory and cannot confirm the hypothesis.
    rows = _dataset(bars)
    n = len(rows)
    a = int(n * PROTOCOL["training_fraction"])
    b = int(n * (PROTOCOL["training_fraction"] + PROTOCOL["buffer_fraction"]))
    train, test = rows[:a], rows[b + PROTOCOL["purge_rows"]:]
    if len(train) < 100 or len(test) < 30:
        raise ValueError("Insufficient chronological train/test observations")
    if max(row["label_available_at"] for row in train) >= min(row["available_at"] for row in test):
        raise ValueError("Label leakage across train-test boundary")
    base = _predict(train, test, feature_key="x_base")
    extended = _predict(train, test, feature_key="x_extended")
    y = [row["y"] for row in test]
    baseline_loss = [(p - actual) ** 2 for p, actual in zip(base, y)]
    extended_loss = [(p - actual) ** 2 for p, actual in zip(extended, y)]
    differences = [a - b for a, b in zip(extended_loss, baseline_loss)]
    ci = _delta_ci(differences)
    experiment_id = digest({"version": VERSION, "protocol": PROTOCOL, "sha": data_sha256, "source": source})
    report = {
        "experiment_id": experiment_id,
        "hypothesis_id": HYPOTHESIS_ID,
        "authority": "RESEARCH_ONLY",
        "status": "EXPLORATORY_EVALUATED_NOT_REPLICATED",
        "data_source": source,
        "data_sha256": data_sha256,
        "data_kind": "OHLCV_AND_AGGREGATE_TAKER_FLOW_NOT_HISTORICAL_L2",
        "protocol": PROTOCOL,
        "protocol_sha256": digest(PROTOCOL),
        "samples": {"total_closed_bars": len(bars), "train": len(train), "unused_buffer": b - a, "purge": PROTOCOL["purge_rows"], "test": len(test), "positive_test": sum(y)},
        "chronology_ms": {"first_train_feature": train[0]["timestamp"], "last_train_label_available": train[-1]["label_available_at"], "first_test_feature": test[0]["timestamp"], "last_test_label_available": test[-1]["label_available_at"]},
        "results": {"brier_baseline": mean(baseline_loss), "brier_extended": mean(extended_loss), "delta_extended_minus_baseline": mean(differences), "descriptive_block_bootstrap_95pct": ci},
        "assessment": "EXPLORATORY_ONLY; CI_CROSSES_ZERO" if ci[0] <= 0 <= ci[1] else "EXPLORATORY_ONLY; CI_EXCLUDES_ZERO_NOT_CONFIRMATORY",
        "limitations": ["Historical market L2 replenishment not tested", "Selection of hypothesis predates this platform; no independent holdout reserved", "Bootstrap is descriptive and does not adjust for multiple testing", "No claims of causality, alpha or deployability"],
    }
    report["result_sha256"] = digest(report)
    return report


class Registry:
    """Local immutable experiment ledger. Never touches VETO production storage."""
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.con = sqlite3.connect(path)
        self.con.execute("CREATE TABLE IF NOT EXISTS hypotheses (id TEXT PRIMARY KEY, title TEXT NOT NULL, claim TEXT NOT NULL, null_claim TEXT NOT NULL, status TEXT NOT NULL, source TEXT NOT NULL, preregistered_at TEXT NOT NULL)")
        self.con.execute("CREATE TABLE IF NOT EXISTS experiments (id TEXT PRIMARY KEY, hypothesis_id TEXT NOT NULL REFERENCES hypotheses(id), payload TEXT NOT NULL, payload_sha256 TEXT NOT NULL, recorded_at TEXT NOT NULL)")
        self.con.commit()

    def seed(self) -> None:
        self.con.execute("INSERT OR IGNORE INTO hypotheses VALUES (?, ?, ?, ?, ?, ?, ?)", (
            HYPOTHESIS_ID, "E1a historical taker-flow proxy", PROTOCOL["question"], PROTOCOL["null"],
            "EXPLORATORY_PILOT_PREVIOUSLY_COMPLETED", "Project Zero report 2026-10-10; PR #447; NOT historical L2",
            "2026-10-10T09:44:41Z"))
        self.con.execute("INSERT OR IGNORE INTO hypotheses VALUES (?, ?, ?, ?, ?, ?, ?)", (
            "FF-E1-L2-20261010", "E1 depth-replenishment resilience", "Completed historical L2 recovery time adds conditional forecast information", "Incremental conditional information is zero", "AWAITING_SEQUENCE_COMPLETE_L2", "Project Zero report 2026-10-10; PR #447", "2026-10-10T09:44:41Z"))
        self.con.commit()

    def record(self, report: dict) -> bool:
        self.seed()
        body = canonical(report).decode()
        row = self.con.execute("SELECT payload_sha256 FROM experiments WHERE id = ?", (report["experiment_id"],)).fetchone()
        if row:
            if row[0] != hashlib.sha256(body.encode()).hexdigest():
                raise ValueError("Attempt to alter existing experiment's immutable report")
            return False
        self.con.execute("INSERT INTO experiments VALUES (?, ?, ?, ?, ?)", (
            report["experiment_id"], report["hypothesis_id"], body,
            hashlib.sha256(body.encode()).hexdigest(), utc_now()))
        self.con.commit()
        return True

    def summary(self) -> dict:
        hypotheses = [dict(zip(("id", "title", "status", "source"), row)) for row in self.con.execute("SELECT id,title,status,source FROM hypotheses ORDER BY id")]
        experiments = [dict(zip(("id", "hypothesis_id", "recorded_at"), row)) for row in self.con.execute("SELECT id,hypothesis_id,recorded_at FROM experiments ORDER BY recorded_at")]
        return {"hypotheses": hypotheses, "experiments": experiments}
