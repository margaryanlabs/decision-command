from pathlib import Path


def test_runtime_uses_bounded_rolling_provider_windows() -> None:
    root = Path(__file__).resolve().parents[1] / "veto_intelligence"
    runtime = (root / "multimodel_runtime.py").read_text(encoding="utf-8")
    store = (root / "multimodel_store.py").read_text(encoding="utf-8")

    assert '"VETO_CORE": 120' in runtime
    assert '"KRONOS": 15 * 60' in runtime
    assert '"FINGPT": 2 * 60 * 60' in runtime
    assert "load_recent_multimodel_evidence" in runtime
    assert "rolling_evidence or row.evidence" in runtime
    assert "observed_at >= $3" in store
    assert "observed_at <= $4" in store
    assert "order by observed_at desc" in store


def test_rolling_consensus_does_not_republish_historical_readings() -> None:
    root = Path(__file__).resolve().parents[1] / "veto_intelligence"
    loader = (root / "multimodel_input_loader.py").read_text(encoding="utf-8")
    runtime = (root / "multimodel_runtime.py").read_text(encoding="utf-8")

    assert "load_recent_provider_evidence" not in loader
    assert "load_recent_multimodel_evidence" in runtime
    assert "persist_multimodel_evidence" in runtime
