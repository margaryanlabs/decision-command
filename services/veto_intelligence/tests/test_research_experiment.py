from dataclasses import replace
from datetime import datetime, timedelta, timezone
import json

import pytest

from veto_intelligence.feature_store import FeatureSnapshot, FeatureValue
from veto_intelligence.qlib_bridge import ResearchRow, prepare_research_dataset
from veto_intelligence.research_factory import CostModel
from veto_intelligence.research_experiment import ExperimentConfig, run_research_experiment

NOW = datetime(2026, 9, 1, tzinfo=timezone.utc)
CONFIG = ExperimentConfig(train=4, test=2, purge=1, embargo=1, minimum_training_rows=3)


def rows():
    result = []
    for minute in range(20):
        at = NOW + timedelta(minutes=minute)
        for symbol in ("BTC", "ETH"):
            value = float(minute % 4 - 1.5)
            feature = FeatureValue("momentum", value, at, "1m", ("trades",), "v1", 95, ("private-source-id",))
            result.append(ResearchRow(FeatureSnapshot(symbol, at, {"momentum": feature}),
                {"momentum": at}, at + timedelta(seconds=30), at + timedelta(seconds=31),
                value * 20, "label-v1", NOW - timedelta(days=1), "regime-v1", "30s", "PUBLIC_MARKET"))
    return result


def prepare(source=None, cost=None):
    return prepare_research_dataset(rows() if source is None else source, feature_names=["momentum"],
        as_of=NOW + timedelta(hours=1), cost_model=cost or CostModel(2, 1, 1))


def test_deterministic_report_identity_and_safe_lineage():
    first = run_research_experiment(prepare(), CONFIG)
    second = run_research_experiment(prepare(list(reversed(rows()))), CONFIG)
    assert first == second
    assert first["authority"] == "RESEARCH_ONLY"
    assert first["promotion"] == "EXISTING_SHADOW_AND_GOVERNANCE_REQUIRED"
    assert "private-source-id" not in json.dumps(first, allow_nan=False)
    assert len({item["observation_id"] for item in first["predictions"]}) == len(first["predictions"])
    assert all(fold["latest_training_label_available_at"] < fold["fit_at"] for fold in first["folds"])
    assert all(fold["test_rows"] == 4 for fold in first["folds"])


def test_future_labels_do_not_change_first_fold_predictions():
    source = rows()
    original = run_research_experiment(prepare(source), CONFIG)
    source = [replace(row, label_return_bps=100_000) if row.snapshot.observed_at >= NOW + timedelta(minutes=5)
              else row for row in source]
    changed = run_research_experiment(prepare(source), CONFIG)
    for before, after in zip(original["predictions"][:4], changed["predictions"][:4]):
        for model in ("ridge", "training_mean", "flat"):
            assert before[model]["prediction_bps"] == after[model]["prediction_bps"]
    assert original["experiment_id"] != changed["experiment_id"]


def test_future_features_do_not_influence_earlier_preprocessing():
    original = run_research_experiment(prepare(), CONFIG)
    source = rows()
    for row in source:
        if row.snapshot.observed_at >= NOW + timedelta(minutes=6):
            row.snapshot.features["momentum"] = replace(row.snapshot.features["momentum"], value=100_000)
    changed = run_research_experiment(prepare(source), CONFIG)
    # First test timestamp is minute 5; later OOS features must not affect its prediction.
    assert [x["ridge"]["prediction_bps"] for x in original["predictions"][:2]] == [
        x["ridge"]["prediction_bps"] for x in changed["predictions"][:2]]


def test_costs_apply_to_both_directions_and_flat_has_no_cost():
    report = run_research_experiment(prepare(), CONFIG)
    assert {item["ridge"]["side"] for item in report["predictions"]} >= {-1, 1}
    for item in report["predictions"]:
        score = item["ridge"]
        assert score["gross_bps"] == score["side"] * item["label_return_bps"]
        assert score["cost_bps"] == (7 if score["side"] else 0)
        assert score["net_bps"] == score["gross_bps"] - score["cost_bps"]
        assert item["flat"]["net_bps"] == item["flat"]["cost_bps"] == 0
    assert report["metrics"]["flat"]["mean_net_bps_per_active_observation"] is None


def test_costs_and_predeclared_config_change_identity():
    original = run_research_experiment(prepare(), CONFIG)
    expensive = run_research_experiment(prepare(cost=CostModel(20, 1, 1)), CONFIG)
    threshold = run_research_experiment(prepare(), replace(CONFIG, signal_threshold_bps=1_000_000))
    assert len({r["experiment_id"] for r in (original, expensive, threshold)}) == 3
    assert expensive["metrics"]["ridge"]["mean_net_bps_per_observation"] < original["metrics"]["ridge"]["mean_net_bps_per_observation"]
    assert threshold["metrics"]["ridge"]["active_observations"] == 0
    assert threshold["metrics"]["ridge"]["mean_net_bps_per_observation"] == 0


def test_constant_features_fit_finite_training_mean():
    source = rows()
    for row in source:
        row.snapshot.features["momentum"] = replace(row.snapshot.features["momentum"], value=1.0)
    report = run_research_experiment(prepare(source), CONFIG)
    for item in report["predictions"]:
        assert item["ridge"]["prediction_bps"] == item["training_mean"]["prediction_bps"]


@pytest.mark.parametrize("changes", [
    {"train": 0}, {"test": True}, {"purge": -1}, {"embargo": -1},
    {"ridge_alpha": 0}, {"ridge_alpha": float("nan")}, {"signal_threshold_bps": -1},
    {"minimum_training_rows": 0}, {"minimum_folds": 0}, {"minimum_feature_quality": 101},
])
def test_invalid_config_fails_closed(changes):
    with pytest.raises(ValueError):
        run_research_experiment(prepare(), replace(CONFIG, **changes))


def test_insufficient_folds_and_purged_training_labels_fail_closed():
    with pytest.raises(ValueError, match="folds"):
        run_research_experiment(prepare(rows()[:8]), CONFIG)
    source = [replace(row, label_available_at=NOW + timedelta(minutes=20)) for row in rows()]
    with pytest.raises(ValueError, match="folds"):
        run_research_experiment(prepare(source), CONFIG)
    with pytest.raises(ValueError, match="training labels"):
        run_research_experiment(prepare(), replace(CONFIG, minimum_training_rows=100))


def test_forged_dataset_cannot_bypass_privacy_or_point_in_time_gates():
    dataset = prepare()
    for changes in ({"data_scope": "PRIVATE_USER"}, {"available_at": {"momentum": NOW + timedelta(days=1)}}):
        forged = replace(dataset, rows=(replace(dataset.rows[0], **changes), *dataset.rows[1:]))
        with pytest.raises(ValueError):
            run_research_experiment(forged, CONFIG)


def test_numerical_overflow_fails_without_report():
    source = rows()
    for row in source:
        row.snapshot.features["momentum"] = replace(row.snapshot.features["momentum"], value=1e308)
    with pytest.raises(ValueError, match="Numerically invalid"):
        run_research_experiment(prepare(source), CONFIG)
