from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone
from dataclasses import replace

import pytest

import veto_intelligence.belief_vintage_publisher as subject
from veto_intelligence.belief_vintage_publisher import BeliefVintagePublisher
from veto_intelligence.feature_store import FeatureSnapshot, FeatureValue
from veto_intelligence.market_belief import FeatureAxis
from veto_intelligence.regime import RegimeSnapshot

NOW = datetime(2026, 10, 8, 14, tzinfo=timezone.utc)
START = NOW - timedelta(seconds=15)


def fixtures(*, observed_at=NOW-timedelta(seconds=2), lineage=("canonical:BTCUSDT:1",)):
    feature = FeatureValue(
        name="oi_delta_pct", value=1.5, observed_at=observed_at,
        lookback="30s", source_inputs=("open_interest",),
        calculation_version="oi-v1", quality=95, lineage_refs=lineage,
    )
    snapshot = FeatureSnapshot(
        instrument_id="BTCUSDT", observed_at=observed_at,
        features={"oi_delta_pct": feature},
    )
    regime = RegimeSnapshot(
        primary="TREND", probabilities={"TREND": 70.0},
        evidence={"TREND": 1.0}, confidence=70.0,
        observed_at=observed_at, model_version="regime-prob-v1",
    )
    return snapshot, regime


def publisher(**kwargs):
    return BeliefVintagePublisher(
        endpoint="https://example.invalid", database="veto",
        username="research", password="",
        started_at=START, clock=lambda: NOW,
        legacy_nonatomic_writes_enabled=kwargs.pop("legacy_nonatomic_writes_enabled", True),
        **kwargs,
    )


def run(worker, snapshot=None, regime=None):
    if snapshot is None:
        snapshot, regime = fixtures()
    return asyncio.run(worker.publish(
        features=snapshot, regime=regime, horizon="5m",
        episode_id="btc-session-a", source_feature_reference=f"BTCUSDT:{regime.observed_at.isoformat()}",
        axes=[FeatureAxis("oi_delta_pct", "derivatives")],
    ))


class FakeHTTPResponse:
    def raise_for_status(self):
        pass


class FakeClient:
    calls = []

    def __init__(self, **kwargs):
        self.writes = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        FakeClient.calls = self.writes
        return False

    async def post(self, url, *, params, content, headers):
        self.writes.append((params["query"], json.loads(content)))
        return FakeHTTPResponse()


def test_publisher_is_opt_in_and_production_authority_is_false():
    with pytest.raises(RuntimeError, match="enabled"):
        run(publisher(enabled=False))
    assert subject.PRODUCTION_DECISION_AUTHORITY is False


def test_valid_snapshot_writes_only_provenanced_research_vintages(monkeypatch):
    monkeypatch.setattr(subject.httpx, "AsyncClient", FakeClient)
    result = run(publisher(enabled=True))
    assert result.feature_rows == 1
    assert result.regime_row_written
    assert result.status == "FUTURE_ONLY_OBSERVED_UNVALIDATED"
    assert len(FakeClient.calls) == 2
    assert "research_feature_vintages" in FakeClient.calls[0][0]
    assert "research_regime_vintages" in FakeClient.calls[1][0]
    assert FakeClient.calls[0][1]["available_at"] == subject._ts(NOW)
    assert FakeClient.calls[0][1]["observed_at"] == subject._ts(NOW - timedelta(seconds=2))
    assert FakeClient.calls[1][1]["observed_at"] == subject._ts(NOW)


def test_prestart_history_and_future_event_fail_closed():
    snap, regime = fixtures(observed_at=START-timedelta(seconds=1))
    with pytest.raises(ValueError, match="historical backfill"):
        run(publisher(enabled=True), snap, regime)
    snap, regime = fixtures(observed_at=NOW+timedelta(seconds=1))
    with pytest.raises(ValueError, match="future event"):
        run(publisher(enabled=True), snap, regime)


def test_stale_event_does_not_gain_freshness_from_publication():
    snap, regime = fixtures(observed_at=START)
    with pytest.raises(ValueError, match="publication lag"):
        run(publisher(enabled=True, maximum_lag_seconds=5), snap, regime)


def test_unprovenanced_feature_does_not_create_fake_regime_history():
    snap, regime = fixtures(lineage=())
    result = run(publisher(enabled=True), snap, regime)
    assert result.feature_rows == 0
    assert not result.regime_row_written


def test_non_numeric_feature_is_omitted_from_gaussian_emission_vintages():
    snap, regime = fixtures()
    snap.features["oi_delta_pct"] = replace(snap.features["oi_delta_pct"], value="UP")
    result = run(publisher(enabled=True), snap, regime)
    assert result.feature_rows == 0


def test_out_of_sync_regime_and_feature_are_rejected():
    snap, regime = fixtures()
    with pytest.raises(ValueError, match="not time-aligned"):
        run(publisher(enabled=True), snap,
            replace(regime, observed_at=NOW-timedelta(seconds=10)))


def test_atomic_capture_uses_single_clickhouse_table_and_frozen_first_availability(monkeypatch):
    monkeypatch.setattr(subject.httpx, "AsyncClient", FakeClient)
    worker = publisher(enabled=True)
    snap, regime = fixtures()
    capture = subject.prepare_atomic_capture(
        worker, features=snap, regime=regime, horizon="5m",
        episode_id="btc-session-a",
        source_feature_reference=f"BTCUSDT:{regime.observed_at.isoformat()}",
        axes=[FeatureAxis("oi_delta_pct", "derivatives")],
    )
    original_sha = capture.payload_sha256
    first = asyncio.run(subject.publish_frozen_atomic_capture(worker, capture))
    second = asyncio.run(subject.publish_frozen_atomic_capture(worker, capture))
    assert first.status == "ATOMIC_RESEARCH_JOURNAL_UNVALIDATED"
    assert second.status == first.status
    assert capture.payload_sha256 == original_sha
    # ClickHouse insert is at-least-once; replay reader deduplicates the frozen ID.
    assert len(FakeClient.calls) == 1
    assert FakeClient.calls[0][0].startswith("INSERT INTO research_belief_capture_journal")
    assert FakeClient.calls[0][1]["capture_id"] == capture.capture_id
    assert FakeClient.calls[0][1]["payload_sha256"] == original_sha


def test_atomic_capture_rejects_no_source_provenance_without_guessing_value():
    worker = publisher(enabled=True)
    snap, regime = fixtures(lineage=())
    with pytest.raises(ValueError, match="no truly provenanced"):
        subject.prepare_atomic_capture(
            worker, features=snap, regime=regime, horizon="5m",
            episode_id="btc-session-a",
            source_feature_reference=f"BTCUSDT:{regime.observed_at.isoformat()}",
            axes=[FeatureAxis("oi_delta_pct", "derivatives")],
        )


def test_atomic_capture_disabled_without_explicit_activation():
    worker = publisher(enabled=False)
    snap, regime = fixtures()
    with pytest.raises(RuntimeError, match="enabled"):
        subject.prepare_atomic_capture(
            worker, features=snap, regime=regime, horizon="5m",
            episode_id="btc-session-a",
            source_feature_reference=f"BTCUSDT:{regime.observed_at.isoformat()}",
            axes=[FeatureAxis("oi_delta_pct", "derivatives")],
        )


def test_atomic_publisher_legacy_two_table_writes_off_by_default():
    worker = subject.BeliefVintagePublisher(
        endpoint="https://example.invalid", database="veto",
        username="research", password="",
        started_at=START, enabled=True, clock=lambda: NOW,
    )
    with pytest.raises(RuntimeError, match="two-table research capture disabled"):
        run(worker)
    snap, regime = fixtures()
    capture = subject.prepare_atomic_capture(
        worker, features=snap, regime=regime, horizon="5m",
        episode_id="btc-session-a",
        source_feature_reference=f"BTCUSDT:{regime.observed_at.isoformat()}",
        axes=[FeatureAxis("oi_delta_pct", "derivatives")],
    )
    assert capture.production_decision_authority is False
