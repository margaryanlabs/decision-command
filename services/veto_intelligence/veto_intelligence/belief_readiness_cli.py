"""Explicit read-only CLI for VETO's future-only research capture journal.

Usage:
  python -m veto_intelligence.belief_readiness_cli \
    --instrument BTCUSDT --horizon 5m --cutoff 2026-10-15T12:00:00+00:00 \
    --since 2026-10-10T12:00:00+00:00 \
    --label-model-version regime-prob-v1 \
    --feature oi_delta_pct:derivatives --feature order_flow_imbalance:flow

Requires VETO_RESEARCH_CLICKHOUSE_URL, VETO_RESEARCH_CLICKHOUSE_DATABASE,
VETO_RESEARCH_CLICKHOUSE_USERNAME and VETO_RESEARCH_CLICKHOUSE_PASSWORD.
Reads only; never fits/promotes a trading strategy or writes any record.
"""
from __future__ import annotations

import argparse
import asyncio
from dataclasses import asdict
from datetime import datetime
import json
import os
import sys

from .belief_data_contract import assemble_asof_training_dataset
from .belief_vintage_reader import BeliefVintageReader, fetch_atomic_capture_window
from .market_belief import FeatureAxis, fit_shadow_regime_model
from .belief_walkforward import run_purged_belief_walkforward

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


def _time(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise ValueError("timestamps must contain a timezone offset")
    return parsed


def _axis(value: str) -> FeatureAxis:
    name, sep, domain = value.partition(":")
    if not sep or not name.strip() or not domain.strip():
        raise argparse.ArgumentTypeError("each --feature must be feature_name:domain")
    return FeatureAxis(name.strip(), domain.strip())


async def collect_readiness(
    *,
    reader: BeliefVintageReader, instrument: str, horizon: str,
    since: datetime, cutoff: datetime, label_model_version: str,
    axes: tuple[FeatureAxis, ...], maximum_feature_age_seconds: float = 30.0,
    minimum_feature_quality: float = 0.7, attempt_fit: bool = False,
    horizon_seconds: int = 300, minimum_regime_samples: int = 8,
    walk_forward: bool = False, registered_regimes: tuple[str, ...] = (),
    wf_minimum_training_rows: int = 100, wf_test_rows: int = 40,
    wf_purge_seconds: int = 600,
) -> dict:
    """Fail closed and label measured data coverage separately from training."""
    vintages = await fetch_atomic_capture_window(
        reader, instrument_id=instrument, horizon=horizon,
        start=since, cutoff=cutoff,
    )
    observed = assemble_asof_training_dataset(
        instrument_id=instrument, horizon=horizon, training_cutoff=cutoff,
        axes=axes, features=vintages.features, regimes=vintages.regimes,
        label_model_version=label_model_version,
        maximum_feature_age_seconds=maximum_feature_age_seconds,
        minimum_feature_quality=minimum_feature_quality,
    )
    labels = tuple(sorted({row.regime for row in observed.rows}))
    result = {
        "status": "RESEARCH_DATA_READINESS_ONLY",
        "research_authority": "SHADOW",
        "production_decision_authority": False,
        "source": vintages.source,
        "raw_feature_vintages": len(vintages.features),
        "raw_label_vintages": len(vintages.regimes),
        "readiness": asdict(observed.readiness),
        "primary_regime_labels": labels,
        "model_fit": "NOT_ATTEMPTED",
        "model_version": None,
        "sample_counts": None,
        "transition_counts": None,
        "validation": "NOT_PERFORMED",
        "walk_forward": "NOT_REQUESTED",
    }
    if walk_forward:
        if len(registered_regimes) < 2 or len(set(registered_regimes)) != len(registered_regimes):
            raise ValueError("walk-forward requires at least two pre-registered exclusive regime labels")
        if observed.readiness.coverage_index < 1.0:
            result["walk_forward"] = "BLOCKED_INCOMPLETE_POINT_IN_TIME_EVIDENCE"
        else:
            report = run_purged_belief_walkforward(
                instrument_id=instrument, rows=observed.rows,
                horizon=horizon, axes=axes, regimes=registered_regimes,
                horizon_seconds=horizon_seconds, evaluation_cutoff=cutoff,
                minimum_training_rows=wf_minimum_training_rows,
                testing_rows_per_fold=wf_test_rows,
                purge_seconds=wf_purge_seconds,
                maximum_evidence_age_seconds=maximum_feature_age_seconds,
            )
            result["walk_forward"] = asdict(report)
            result["validation"] = ("DESCRIPTIVE_ROLLING_ORIGIN_UNCALIBRATED"
                                    if report.scored_folds >= 2
                                    else "INSUFFICIENT_PURGED_OUT_OF_SAMPLE_FOLDS")
    if not attempt_fit:
        return result
    if observed.readiness.coverage_index < 1:
        result["model_fit"] = "BLOCKED_INCOMPLETE_POINT_IN_TIME_EVIDENCE"
        return result
    if len(labels) < 2:
        result["model_fit"] = "BLOCKED_INSUFFICIENT_REGIME_DIVERSITY"
        return result
    try:
        model = fit_shadow_regime_model(
            observed.rows, horizon=horizon, step_seconds=horizon_seconds,
            axes=axes, regimes=labels, trained_until=cutoff,
            model_version=f"exploratory-{instrument}-{horizon}-{cutoff.isoformat()}",
            minimum_regime_samples=minimum_regime_samples,
        )
    except ValueError as exc:
        result["model_fit"] = "BLOCKED_TRAINING_VALIDATION"
        # Safe errors never contain credentials, SQL or original payloads.
        result["training_blocker"] = str(exc)
    else:
        result["model_fit"] = "TRAINED_SHADOW_UNVALIDATED"
        result["model_version"] = model.model_version
        result["sample_counts"] = dict(zip(model.regimes, model.sample_counts))
        result["transition_counts"] = dict(zip(model.regimes, model.transition_counts))
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="VETO SHADOW ClickHouse data readiness (read-only)")
    parser.add_argument("--instrument", required=True)
    parser.add_argument("--horizon", required=True)
    parser.add_argument("--since", type=_time, required=True)
    parser.add_argument("--cutoff", type=_time, required=True)
    parser.add_argument("--label-model-version", required=True)
    parser.add_argument("--feature", type=_axis, action="append", required=True)
    parser.add_argument("--max-feature-age-seconds", type=float, default=30.0)
    parser.add_argument("--min-feature-quality", type=float, default=0.7)
    parser.add_argument("--attempt-fit", action="store_true")
    parser.add_argument("--horizon-seconds", type=int, default=300)
    parser.add_argument("--walk-forward", action="store_true")
    parser.add_argument("--regime-label", action="append")
    parser.add_argument("--wf-minimum-training-rows", type=int, default=100)
    parser.add_argument("--wf-test-rows", type=int, default=40)
    parser.add_argument("--wf-purge-seconds", type=int, default=600)
    args = parser.parse_args(argv)
    axes = tuple(args.feature)
    names = {axis.name for axis in axes}
    if len(names) != len(axes):
        parser.error("--feature names must be unique")
    if args.horizon_seconds <= 0:
        parser.error("--horizon-seconds must be positive")
    env = {
        key: os.environ.get("VETO_RESEARCH_CLICKHOUSE_" + key, "")
        for key in ("URL", "DATABASE", "USERNAME", "PASSWORD")
    }
    if not env["URL"] or not env["DATABASE"] or not env["USERNAME"]:
        parser.error("explicit VETO_RESEARCH_CLICKHOUSE_URL/DATABASE/USERNAME required")
    reader = BeliefVintageReader(
        endpoint=env["URL"], database=env["DATABASE"],
        username=env["USERNAME"], password=env["PASSWORD"],
    )
    try:
        report = asyncio.run(collect_readiness(
            reader=reader, instrument=args.instrument, horizon=args.horizon,
            since=args.since, cutoff=args.cutoff,
            label_model_version=args.label_model_version,
            axes=axes, maximum_feature_age_seconds=args.max_feature_age_seconds,
            minimum_feature_quality=args.min_feature_quality,
            attempt_fit=args.attempt_fit,
            horizon_seconds=args.horizon_seconds,
            walk_forward=args.walk_forward,
            registered_regimes=tuple(args.regime_label or ()),
            wf_minimum_training_rows=args.wf_minimum_training_rows,
            wf_test_rows=args.wf_test_rows,
            wf_purge_seconds=args.wf_purge_seconds,
        ))
    except Exception as exc:
        # Do not echo raw HTTP response, ClickHouse host, bearer token,
        # connection URL, SQL parameters or credentials to user logs.
        print(json.dumps({"status": "RESEARCH_READINESS_UNAVAILABLE",
                          "error_type": type(exc).__name__,
                          "production_decision_authority": False}), file=sys.stderr)
        return 2
    print(json.dumps(report, sort_keys=True, indent=2, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
