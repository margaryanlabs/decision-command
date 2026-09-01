from dataclasses import FrozenInstanceError, replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.feature_store import FeatureSnapshot, FeatureValue
from veto_intelligence.qlib_bridge import ResearchRow, prepare_research_dataset, qlib_frame, research_folds
from veto_intelligence.research_factory import CostModel, benjamini_hochberg, purged_embargo_splits

NOW = datetime(2026, 9, 1, 12, tzinfo=timezone.utc)


def row(minute=0, symbol="BTC", **changes):
    at = NOW + timedelta(minutes=minute)
    feature = FeatureValue("momentum", .12, at - timedelta(seconds=2), "5m", ("trades",), "momentum-v1", 95, ("observation-1",))
    values = dict(snapshot=FeatureSnapshot(symbol, at, {"momentum": feature}),
        available_at={"momentum": at - timedelta(seconds=1)}, label_end_at=at + timedelta(seconds=30),
        label_available_at=at + timedelta(seconds=31), label_return_bps=12, label_version="return-v2",
        universe_as_of=NOW - timedelta(days=1), regime_version="regime-v2", horizon="30s", data_scope="PUBLIC_MARKET")
    return ResearchRow(**(values | changes))


def dataset(rows=None):
    return prepare_research_dataset(rows or [row()], feature_names=["momentum"],
        as_of=NOW + timedelta(hours=1), cost_model=CostModel(2, 1, 1))


def test_research_manifest_is_reproducible_and_cannot_authorize_trading():
    first = dataset([row(0), row(1)])
    second = dataset([row(1), row(0)])
    assert first.fingerprint == second.fingerprint
    assert first.manifest()["authority"] == "RESEARCH_ONLY"
    assert first.manifest()["round_trip_cost_bps"] == 7
    assert first.manifest()["promotion"] == "EXISTING_SHADOW_AND_GOVERNANCE_REQUIRED"


@pytest.mark.parametrize("change", [
    {"available_at": {"momentum": NOW + timedelta(seconds=1)}},
    {"label_available_at": NOW + timedelta(hours=2)},
    {"universe_as_of": NOW + timedelta(seconds=1)},
    {"label_return_bps": float("nan")},
    {"data_scope": "PRIVATE_USER"},
])
def test_research_rejects_unavailable_or_private_evidence(change):
    with pytest.raises(ValueError):
        dataset([row(**change)])


def test_feature_versions_and_identity_cannot_be_silently_mixed():
    with pytest.raises(ValueError):
        dataset([row(), row()])
    with pytest.raises(ValueError):
        dataset([row(), row(1, regime_version="regime-v3")])


def test_dataset_remains_immutable_after_feature_store_changes():
    source = row()
    prepared = dataset([source])
    source.snapshot.features["momentum"] = replace(source.snapshot.features["momentum"], value=.99)
    source.snapshot.instrument_id = "ETH"
    source.available_at["momentum"] = NOW + timedelta(days=1)
    assert prepared.rows[0].snapshot.instrument_id == "BTC"
    assert prepared.rows[0].snapshot.features["momentum"].value == .12
    with pytest.raises(TypeError):
        prepared.rows[0].snapshot.features["momentum"] = source.snapshot.features["momentum"]
    with pytest.raises(FrozenInstanceError):
        prepared.rows[0].snapshot.instrument_id = "SOL"


def test_walk_forward_keeps_assets_at_same_time_together_and_purges_labels():
    prepared = dataset([row(minute, symbol) for minute in range(10) for symbol in ["BTC", "ETH"]])
    folds = research_folds(prepared, train=3, test=2, purge=1, embargo=1)
    assert folds
    for train, test in folds:
        fit_at = min(prepared.rows[i].snapshot.observed_at for i in test)
        assert all(prepared.rows[i].label_available_at < fit_at for i in train)
        assert all(prepared.rows[i].label_end_at < fit_at for i in train)
        assert len(test) == 4
        assert not set(train).intersection(test)


def test_qlib_frame_preserves_instrument_time_feature_and_label_identity():
    frame = qlib_frame(dataset([row(1, "ETH"), row(0, "BTC")]))
    assert list(frame.index.names) == ["datetime", "instrument"]
    assert frame.index.is_monotonic_increasing
    assert list(frame.columns) == [("feature", "momentum"), ("label", "return_bps")]
    assert frame.loc[(NOW, "BTC"), ("feature", "momentum")] == .12
    assert frame.loc[(NOW, "BTC"), ("label", "return_bps")] == 12


@pytest.mark.parametrize("pvalue", [float("nan"), float("inf"), -0.1, 1.1])
def test_invalid_pvalues_cannot_pass_discovery_control(pvalue):
    with pytest.raises(ValueError):
        benjamini_hochberg([.01, pvalue])


@pytest.mark.parametrize("options", [{"train": 0}, {"test": 0}, {"purge": -1}, {"embargo": -1}, {"test": True}])
def test_invalid_fold_sizes_fail_before_looping(options):
    with pytest.raises(ValueError):
        purged_embargo_splits(100, **options)
