from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

import pytest

import veto_intelligence.belief_readiness_cli as cli
from veto_intelligence.belief_data_contract import (
    ResearchFeatureVintage, ResearchRegimeVintage,
)
from veto_intelligence.belief_vintage_reader import ResearchVintages
from veto_intelligence.market_belief import FeatureAxis

NOW = datetime(2026, 10, 8, 15, tzinfo=timezone.utc)
EVENT = NOW - timedelta(seconds=5)


class DummyReader:
    pass


def run(monkeypatch, vintages, *, attempt_fit=False):
    async def return_records(*args, **kwargs):
        return vintages
    monkeypatch.setattr(cli, "fetch_atomic_capture_window", return_records)
    return asyncio.run(cli.collect_readiness(
        reader=DummyReader(), instrument="BTCUSDT", horizon="5m",
        since=NOW-timedelta(hours=1), cutoff=NOW,
        label_model_version="regime-prob-v1",
        axes=(FeatureAxis("funding", "derivatives"),),
        attempt_fit=attempt_fit,
    ))


def test_absent_capture_history_remains_unavailable(monkeypatch):
    result = run(monkeypatch, ResearchVintages((), (), "ATOMIC_RESEARCH_CAPTURE_JOURNAL"))
    assert result["readiness"]["status"] == "NO_POINT_IN_TIME_LABELS"
    assert result["model_fit"] == "NOT_ATTEMPTED"
    assert result["production_decision_authority"] is False


def test_training_not_started_without_label_diversity(monkeypatch):
    f = ResearchFeatureVintage(
        instrument_id="BTCUSDT", horizon="5m", episode_id="a",
        name="funding", domain="derivatives", value=0.8,
        observed_at=EVENT, available_at=NOW,
        lineage_reference="raw:real", calculation_version="v1", quality_index=0.95,
    )
    label = ResearchRegimeVintage(
        instrument_id="BTCUSDT", horizon="5m", episode_id="a",
        primary_regime="TREND", observed_at=NOW, available_at=NOW,
        model_version="regime-prob-v1",
        feature_snapshot_reference="BTCUSDT:original",
    )
    result = run(monkeypatch, ResearchVintages((f,), (label,), "ATOMIC_RESEARCH_CAPTURE_JOURNAL"),
                 attempt_fit=True)
    assert result["readiness"]["coverage_index"] == 1.0
    assert result["model_fit"] == "BLOCKED_INSUFFICIENT_REGIME_DIVERSITY"
    assert result["validation"] == "NOT_PERFORMED"


def test_missing_feature_cannot_pass_into_model(monkeypatch):
    label = ResearchRegimeVintage(
        instrument_id="BTCUSDT", horizon="5m", episode_id="a",
        primary_regime="TREND", observed_at=NOW, available_at=NOW,
        model_version="regime-prob-v1", feature_snapshot_reference="BTCUSDT:original",
    )
    result = run(monkeypatch, ResearchVintages((), (label,), "ATOMIC_RESEARCH_CAPTURE_JOURNAL"),
                 attempt_fit=True)
    assert result["readiness"]["coverage_index"] == 0
    assert result["model_fit"] == "BLOCKED_INCOMPLETE_POINT_IN_TIME_EVIDENCE"


def test_timezone_missing_or_feature_axis_invalid():
    with pytest.raises(ValueError, match="timezone"):
        cli._time("2026-10-08T15:00:00")
    with pytest.raises(Exception, match="feature"):
        cli._axis("funding")


def test_private_database_is_not_implicitly_discovered(monkeypatch):
    for name in ("URL", "DATABASE", "USERNAME"):
        monkeypatch.delenv("VETO_RESEARCH_CLICKHOUSE_" + name, raising=False)
    with pytest.raises(SystemExit):
        cli.main([
            "--instrument", "BTCUSDT", "--horizon", "5m",
            "--since", "2026-10-07T15:00:00Z",
            "--cutoff", "2026-10-08T15:00:00Z",
            "--label-model-version", "regime-prob-v1",
            "--feature", "funding:derivatives",
        ])
