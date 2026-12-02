"""Point-in-time paired WAIT experiment and an offline calibration challenger."""
from __future__ import annotations

from bisect import bisect_right
from dataclasses import dataclass
from math import isfinite
from statistics import fmean

import numpy as np

STUDY_VERSION = "helix-wait-paired-v1"
MODEL_VERSION = "veto-ridge-outcome-v1"


@dataclass(frozen=True)
class Protocol:
    horizon: int = 3
    fee_bps: float = 10.0
    slippage_bps: float = 10.0
    stress_bps: float = 30.0
    window: int = 20
    volatility_ratio: float = 1.7
    folds: int = 4

    def validate(self):
        if not 1 <= self.horizon <= 24 or not 8 <= self.window <= 96 or not 3 <= self.folds <= 8:
            raise ValueError("invalid protocol dimensions")
        if not all(isfinite(v) and 0 <= v <= 200 for v in (self.fee_bps, self.slippage_bps, self.stress_bps)):
            raise ValueError("invalid costs")
        if not 1 <= self.volatility_ratio <= 10:
            raise ValueError("invalid WAIT threshold")


def classify_regime(prices, current, benchmark, config):
    ratio = current / max(benchmark, 1e-12)
    return ("RISK_HIGH" if ratio > config.volatility_ratio else
            "TREND_UP" if prices[-1] > prices[0] else "OTHER"), ratio


def _features(bars, i, config):
    prices = np.array([b[5] for b in bars[i - 2 * config.window:i + 1]])
    returns = np.diff(np.log(prices))
    past, current = np.split(returns, 2)
    vol = float(current.std())
    regime, ratio = classify_regime(prices[-config.window:], vol, float(past.std()), config)
    return (float(current.sum()), vol, min(ratio, 50.0)), regime


def collect_opportunities(bars, funding, config):
    """Fixed directional baseline; accepted and skipped trades share opportunity IDs."""
    closes = [row[1] for row in bars]
    funding_times = [row[0] for row in funding]
    records, next_free = [], 0
    for i in range(2 * config.window, len(bars) - config.horizon):
        if i < next_free:
            continue
        features, regime = _features(bars, i, config)
        if features[0] <= 0:
            continue
        # Entry uses the next open. At the same timestamp funding settles first.
        entry, exit = bars[i + 1], bars[i + config.horizon]
        left = bisect_right(funding_times, entry[0])
        right = bisect_right(funding_times, exit[1])
        funding_bps = sum(rate * mark / entry[2] for _, rate, mark in funding[left:right]) * 10_000
        gross_bps = 10_000 * (exit[5] / entry[2] - 1.0)
        net = gross_bps - funding_bps - config.fee_bps - config.slippage_bps
        records.append({
            "signal_ms": closes[i], "matures_ms": exit[1], "features": features,
            "regime": regime, "wait": regime == "RISK_HIGH", "net_bps": net,
            "funding_bps": funding_bps, "decision": "WAIT" if regime == "RISK_HIGH" else "ENTER_CANDIDATE",
        })
        next_free = i + config.horizon
    return records


def splits(bars, config):
    """Hold out the last 20%. Gaps may remove labels at any cut."""
    first = len(bars) // 2
    holdout = (len(bars) * 4) // 5
    width = (holdout - first) // config.folds
    if width < max(config.horizon + 2, 12):
        raise ValueError("insufficient market history for declared windows")
    return [(bars[first + index * width][0], bars[first + (index + 1) * width][0])
            for index in range(config.folds)] + [(bars[holdout][0], bars[-1][1])]


def _summary(records, stress):
    net = [r["net_bps"] for r in records]
    def compare(extra):
        benchmark = [value - extra for value in net]
        policy = [0.0 if r["wait"] else value for r, value in zip(records, benchmark)]
        delta = [a - b for a, b in zip(policy, benchmark)]
        # Contiguous-block uncertainty estimate. Small partitions are descriptive only.
        interval = None
        if len(delta) >= 40:
            rng = np.random.default_rng(42)
            block = max(2, int(len(delta) ** (1 / 3)))
            offsets = np.arange(block)
            starts = rng.integers(0, len(delta), (750, (len(delta) + block - 1) // block))
            drawn = np.asarray(delta)[((starts[..., None] + offsets) % len(delta)).reshape(750, -1)[:, :len(delta)]]
            interval = [float(x) for x in np.quantile(drawn.mean(axis=1), [0.025, 0.975])]
        return {"baseline_mean_bps": fmean(benchmark) if net else None,
                "wait_policy_mean_bps": fmean(policy) if net else None,
                "paired_delta_mean_bps": fmean(delta) if net else None, "block_bootstrap_95_bps": interval}
    return {"n": len(net), "wait_count": sum(r["wait"] for r in records),
            "base": compare(0), "stress": compare(stress)}


def run_study(bars, funding, config=Protocol()):
    config.validate()
    windows = splits(bars, config)
    records = collect_opportunities(bars, funding, config)
    receipts = []
    for index, (start, stop) in enumerate(windows):
        # Keep labels that fully mature in the evaluation window.
        scoped = [r for r in records if start <= r["signal_ms"] and r["matures_ms"] < stop]
        receipts.append({
            "kind": "holdout" if index == len(windows) - 1 else "validation",
            "start_ms": start, "stop_ms": stop, **_summary(scoped, config.stress_bps),
            "by_regime": {regime: _summary([r for r in scoped if r["regime"] == regime], config.stress_bps)
                          for regime in ("RISK_HIGH", "TREND_UP", "OTHER")},
        })
    return {"version": STUDY_VERSION, "result_class": "MODELLED_OBSERVATIONS",
            "windows": receipts, "opportunities": records}


def train_challenger(bars, funding, config=Protocol()):
    config.validate()
    records = collect_opportunities(bars, funding, config)
    windows = splits(bars, config)
    train_stop = windows[0][0]
    evaluation_start, evaluation_end = windows[-1]
    train = [r for r in records if r["matures_ms"] < train_stop]
    evaluation = [r for r in records if evaluation_start <= r["signal_ms"] and r["matures_ms"] < evaluation_end]
    if len(train) < 30 or len(evaluation) < 15:
        raise ValueError("insufficient labelled outcomes")
    x = np.array([r["features"] for r in train])
    y = np.array([r["net_bps"] > 0 for r in train], dtype=float)
    if np.min(y) == np.max(y):
        raise ValueError("insufficient outcome diversity")
    center, scale = x.mean(axis=0), x.std(axis=0)
    scale[scale == 0] = 1.0
    standardized = (x - center) / scale
    mean = float(y.mean())
    weights = np.linalg.solve(standardized.T @ standardized + np.eye(x.shape[1]), standardized.T @ (y - mean))
    test_x = np.array([r["features"] for r in evaluation])
    observed = np.array([r["net_bps"] > 0 for r in evaluation], dtype=float)
    predictions = np.clip(mean + ((test_x - center) / scale) @ weights, 0.01, 0.99)
    return {
        "version": MODEL_VERSION, "state": "CANDIDATE", "parameters": {
            "intercept": mean, "center": center.tolist(), "scale": scale.tolist(), "weights": weights.tolist()},
        "evaluation": {"train_count": len(train), "holdout_count": len(evaluation), "train_stop_ms": train_stop,
                       "holdout_start_ms": evaluation_start, "holdout_stop_ms": evaluation_end,
                       "brier": float(np.mean((predictions - observed) ** 2)),
                       "baseline_brier": float(np.mean((mean - observed) ** 2))},
    }


def challenger_diagnostics(bars, funding, config=Protocol()):
    """Offline diagnostics for the existing ridge candidate on its original holdout.

    No independent holdout, retraining schedule, registry mutation or promotion.
    Caller must supply validated immutable market snapshots; synthetic inputs are
    development fixtures only. Bins and stress comparison are descriptive.
    """
    model = train_challenger(bars, funding, config)
    metrics = model["evaluation"]
    params = model["parameters"]
    records = [r for r in collect_opportunities(bars, funding, config)
               if metrics["holdout_start_ms"] <= r["signal_ms"]
               and r["matures_ms"] < metrics["holdout_stop_ms"]]
    if len(records) != metrics["holdout_count"]:
        raise ValueError("holdout reconciliation failed")
    x = np.asarray([r["features"] for r in records])
    y = np.asarray([r["net_bps"] > 0 for r in records], dtype=float)
    pred = np.clip(params["intercept"] +
                   ((x - params["center"]) / params["scale"]) @ params["weights"], .01, .99)
    baseline = float(params["intercept"])
    if not np.isfinite(pred).all() or not 0 < baseline < 1:
        raise ValueError("invalid candidate predictions")
    brier = float(np.mean((pred-y)**2))
    base_brier = float(np.mean((baseline-y)**2))
    if not (abs(brier-metrics["brier"]) <= 1e-12 and
            abs(base_brier-metrics["baseline_brier"]) <= 1e-12):
        raise ValueError("candidate metric reconciliation failed")
    def log_loss(p):
        return float(-np.mean(y*np.log(p)+(1-y)*np.log1p(-p)))
    bins = []
    for i in range(5):
        lo, hi = i/5, (i+1)/5
        mask = (pred >= lo) & (pred < hi if i < 4 else pred <= hi)
        n = int(mask.sum())
        bins.append({"lower": lo, "upper": hi, "n": n,
                     "mean_prediction": float(pred[mask].mean()) if n else None,
                     "observed_rate": float(y[mask].mean()) if n else None})
    stress_y = np.asarray([r["net_bps"] > config.stress_bps for r in records], dtype=float)
    return {"version": "veto-ridge-diagnostics-v1", "model_version": MODEL_VERSION,
            "classification": "ORIGINAL_HOLDOUT_DESCRIPTIVE_ONLY", "holdout_n": len(records),
            "observed_positive_rate": float(y.mean()), "training_positive_rate": baseline,
            "brier": brier, "baseline_brier": base_brier,
            "log_loss": log_loss(pred), "baseline_log_loss": log_loss(baseline),
            "calibration_bins": bins,
            "stress": {"additional_cost_bps": config.stress_bps,
                       "positive_rate": float(stress_y.mean()),
                       "brier_fixed_predictions": float(np.mean((pred-stress_y)**2)),
                       "baseline_brier_fixed_predictions": float(np.mean((baseline-stress_y)**2))},
            "independent_holdout_verified": False, "calibration_established": False,
            "quality_claim": "NOT_ESTABLISHED", "promotion_authorized": False,
            "grants_execution_authority": False}
