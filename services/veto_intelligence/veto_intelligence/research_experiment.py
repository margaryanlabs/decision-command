"""Offline walk-forward baseline experiments. Never imported by the decision worker.

Each scored row is an independent hypothetical unit-notional round trip, not
a portfolio equity curve. Overlapping labels are not independent trades.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from hashlib import sha256
import json
from math import isfinite
from statistics import mean

import numpy as np

from .qlib_bridge import ResearchDataset, prepare_research_dataset, research_folds

EXPERIMENT_VERSION = "veto-walk-forward-ridge-v1"


@dataclass(frozen=True, slots=True)
class ExperimentConfig:
    train: int = 240
    test: int = 60
    purge: int = 10
    embargo: int = 10
    ridge_alpha: float = 1.0
    signal_threshold_bps: float = 0.0
    minimum_training_rows: int = 30
    minimum_folds: int = 2
    minimum_feature_quality: float = 70.0

    def validate(self) -> None:
        for name in ("train", "test", "purge", "embargo", "minimum_training_rows", "minimum_folds"):
            value = getattr(self, name)
            minimum = 0 if name in {"purge", "embargo"} else 1
            if isinstance(value, bool) or not isinstance(value, int) or value < minimum:
                raise ValueError(f"Invalid experiment setting: {name}")
        for name in ("ridge_alpha", "signal_threshold_bps", "minimum_feature_quality"):
            value = getattr(self, name)
            if isinstance(value, bool) or not isinstance(value, (float, int)) or not isfinite(value):
                raise ValueError(f"Invalid experiment setting: {name}")
        if self.ridge_alpha <= 0 or self.signal_threshold_bps < 0:
            raise ValueError("Positive ridge alpha and nonnegative signal threshold required")
        if not 0 <= self.minimum_feature_quality <= 100:
            raise ValueError("Feature quality must be in 0..100")


def _hash(value: object) -> str:
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def _fit_predict(train_x: np.ndarray, train_y: np.ndarray, test_x: np.ndarray, alpha: float) -> np.ndarray:
    # All preprocessing is fitted exclusively on this fold's available training rows.
    with np.errstate(over="raise", invalid="raise", divide="raise"):
        center = train_x.mean(axis=0)
        scale = train_x.std(axis=0)
        scale = np.where(scale > 1e-12, scale, 1.0)
        x = (train_x - center) / scale
        y_center = train_y.mean()
        coefficients = np.linalg.solve(x.T @ x + alpha * np.eye(x.shape[1]), x.T @ (train_y - y_center))
        predictions = ((test_x - center) / scale) @ coefficients + y_center
    if not np.isfinite(predictions).all():
        raise ValueError("Non-finite research predictions")
    return predictions


def _score(prediction: float, actual: float, cost: float, threshold: float) -> dict[str, float | int]:
    side = 1 if prediction > threshold else -1 if prediction < -threshold else 0
    gross = side * actual
    charged = cost if side else 0.0
    return {"prediction_bps": prediction, "side": side, "gross_bps": gross,
            "cost_bps": charged, "net_bps": gross - charged,
            "absolute_error_bps": abs(prediction - actual)}


def _summary(scores: list[dict]) -> dict[str, float | int | None]:
    active = [score for score in scores if score["side"]]
    return {
        "observations": len(scores), "active_observations": len(active),
        "mean_absolute_error_bps": mean(score["absolute_error_bps"] for score in scores),
        "mean_gross_bps_per_observation": mean(score["gross_bps"] for score in scores),
        "mean_cost_bps_per_observation": mean(score["cost_bps"] for score in scores),
        "mean_net_bps_per_observation": mean(score["net_bps"] for score in scores),
        "mean_net_bps_per_active_observation": mean(score["net_bps"] for score in active) if active else None,
    }


def run_research_experiment(dataset: ResearchDataset, config: ExperimentConfig = ExperimentConfig()) -> dict:
    """Fit deterministic ridge baselines and return a JSON-safe, non-authoritative report.

    This runs without Qlib, network, database credentials or production writes.
    Input is the same point-in-time dataset accepted by the Qlib frame adapter.
    Threshold/alpha must be chosen before inspecting these OOS results. This
    function does not tune parameters or select/promote a champion.
    """
    config.validate()
    # ResearchDataset is publicly constructible: revalidate rather than trusting
    # a caller-provided fingerprint or an unchecked manually constructed object.
    prepared = prepare_research_dataset(dataset.rows, feature_names=dataset.feature_names,
        as_of=dataset.as_of, cost_model=dataset.cost_model,
        minimum_feature_quality=config.minimum_feature_quality)
    folds = research_folds(prepared, train=config.train, test=config.test,
        purge=config.purge, embargo=config.embargo)
    if len(folds) < config.minimum_folds:
        raise ValueError("Insufficient point-in-time folds for this experiment")
    if any(len(training) < config.minimum_training_rows for training, _ in folds):
        raise ValueError("Insufficient available training labels after purging")
    manifest = prepared.manifest()
    identity = {"experiment_version": EXPERIMENT_VERSION, "dataset": manifest,
                "config": asdict(config), "numpy_version": np.__version__}
    predictions = []
    fold_reports = []
    seen = set()
    for fold_id, (training, testing) in enumerate(folds):
        train_x = np.array([[prepared.rows[i].snapshot.features[name].value
                            for name in prepared.feature_names] for i in training], dtype=float)
        train_y = np.array([prepared.rows[i].label_return_bps for i in training], dtype=float)
        test_x = np.array([[prepared.rows[i].snapshot.features[name].value
                           for name in prepared.feature_names] for i in testing], dtype=float)
        try:
            forecast = _fit_predict(train_x, train_y, test_x, config.ridge_alpha)
            baseline = float(train_y.mean())
        except (FloatingPointError, np.linalg.LinAlgError) as exc:
            raise ValueError("Numerically invalid research fold") from exc
        fold_rows = []
        for index, predicted in zip(testing, forecast, strict=True):
            if index in seen:
                raise ValueError("An observation cannot be scored in multiple OOS folds")
            seen.add(index)
            row = prepared.rows[index]
            actual = float(row.label_return_bps)
            item = {"fold": fold_id, "observation_id": _hash([prepared.fingerprint, index]),
                "observed_at": row.snapshot.observed_at.isoformat(), "label_return_bps": actual}
            for model, value in (("ridge", float(predicted)), ("training_mean", baseline), ("flat", 0.0)):
                item[model] = _score(value, actual, prepared.cost_model.round_trip_bps, config.signal_threshold_bps)
            fold_rows.append(item)
        predictions.extend(fold_rows)
        fold_reports.append({"fold": fold_id, "training_rows": len(training), "test_rows": len(testing),
            "fit_at": min(prepared.rows[i].snapshot.observed_at for i in testing).isoformat(),
            "latest_training_label_available_at": max(prepared.rows[i].label_available_at for i in training).isoformat(),
            "test_end_at": max(prepared.rows[i].snapshot.observed_at for i in testing).isoformat(),
            "metrics": {name: _summary([item[name] for item in fold_rows]) for name in ("ridge", "training_mean", "flat")}})
    report = {**identity, "experiment_id": _hash(identity), "authority": "RESEARCH_ONLY",
        "promotion": "EXISTING_SHADOW_AND_GOVERNANCE_REQUIRED", "status": "EVALUATED_OFFLINE",
        "measurement": "INDEPENDENT_UNIT_NOTIONAL_ROUND_TRIPS_NOT_PORTFOLIO_RETURNS",
        "limitations": ["Overlapping labels are dependent; no Sharpe, win probability or portfolio PnL is inferred.",
            "Static round-trip costs exclude funding, borrow, latency, capacity and queue effects.",
            "Repeated experiments require separate multiple-testing and holdout review before shadow admission."],
        "folds": fold_reports, "predictions": predictions,
        "metrics": {name: _summary([item[name] for item in predictions]) for name in ("ridge", "training_mean", "flat")}}
    # Fail before publishing any partial report if arithmetic overflowed.
    report["result_fingerprint"] = _hash(report)
    return report
