from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json

import pytest

import veto_intelligence.belief_vintage_reader as source
from veto_intelligence.belief_capture_journal import make_research_capture, journal_row
from veto_intelligence.belief_data_contract import assemble_asof_training_dataset
from veto_intelligence.belief_vintage_reader import (
    BeliefVintageReader, fetch_atomic_capture_window,
)
from veto_intelligence.market_belief import FeatureAxis

NOW = datetime(2026, 10, 8, 15, tzinfo=timezone.utc)
EVENT = NOW - timedelta(seconds=5)


def record():
    return journal_row(make_research_capture(
        instrument_id="BTCUSDT", horizon="5m", episode_id="session-A",
        regime="TREND", regime_model_version="regime-prob-v1",
        source_feature_reference=f"BTCUSDT:{EVENT.isoformat()}",
        event_observed_at=EVENT, collector_started_at=NOW - timedelta(seconds=20),
        captured_at=NOW, features=[{
            "name": "funding", "domain": "derivatives", "value": 1.1,
            "calculation_version": "funding-z-v1", "observed_at": EVENT,
            "lineage_references": ["canonical:venue:BTCUSDT:1"],
            "quality_index": 0.95,
        }],
    ))


class Response:
    def __init__(self, rows):
        self.text = "\n".join(json.dumps(row) for row in rows)

    def raise_for_status(self):
        pass


class Client:
    returned = []
    queries = []

    def __init__(self, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        pass

    async def post(self, url, *, params):
        Client.queries.append(params)
        return Response(Client.returned)


def fetch(*, maximum_rows=100):
    reader = BeliefVintageReader("https://example.invalid", "veto", "research", "")
    return asyncio.run(fetch_atomic_capture_window(
        reader, instrument_id="BTCUSDT", horizon="5m",
        start=NOW-timedelta(days=1), cutoff=NOW,
        maximum_rows=maximum_rows,
    ))


def test_atomic_journal_to_training_contract(monkeypatch):
    monkeypatch.setattr(source.httpx, "AsyncClient", Client)
    Client.returned = [record()]
    Client.queries = []
    data = fetch()
    assert data.source == "ATOMIC_RESEARCH_CAPTURE_JOURNAL"
    assert len(data.regimes) == 1
    assert len(data.features) == 1
    joined = assemble_asof_training_dataset(
        instrument_id="BTCUSDT", horizon="5m",
        training_cutoff=NOW, axes=[FeatureAxis("funding", "derivatives")],
        features=data.features, regimes=data.regimes,
        label_model_version="regime-prob-v1",
        maximum_feature_age_seconds=30,
    )
    assert joined.readiness.coverage_index == 1
    assert joined.rows[0].features["funding"] == pytest.approx(1.1)
    assert joined.rows[0].feature_available_at["funding"] == NOW
    assert "research_belief_capture_journal" in Client.queries[0]["query"]
    assert "regime_history" not in Client.queries[0]["query"]


def test_exact_retry_does_not_inflate_training_history(monkeypatch):
    monkeypatch.setattr(source.httpx, "AsyncClient", Client)
    Client.returned = [record(), record(), record()]
    result = fetch()
    assert len(result.regimes) == 1
    assert len(result.features) == 1


def test_bound_raw_row_limit_rejects_truncation(monkeypatch):
    monkeypatch.setattr(source.httpx, "AsyncClient", Client)
    Client.returned = [record(), record()]
    with pytest.raises(ValueError, match="truncated"):
        fetch(maximum_rows=1)


def test_bad_capture_checksum_quarantined(monkeypatch):
    monkeypatch.setattr(source.httpx, "AsyncClient", Client)
    tampered = record()
    tampered["payload_sha256"] = "f" * 64
    Client.returned = [tampered]
    with pytest.raises(ValueError, match="checksum"):
        fetch()
