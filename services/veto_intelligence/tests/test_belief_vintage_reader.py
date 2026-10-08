from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

import httpx
import pytest

import veto_intelligence.belief_vintage_reader as source
from veto_intelligence.belief_vintage_reader import (
    PRODUCTION_DECISION_AUTHORITY,
    BeliefVintageReader,
)

START = datetime(2026, 10, 1, tzinfo=timezone.utc)
CUTOFF = datetime(2026, 10, 8, tzinfo=timezone.utc)


class DummyResponse:
    def __init__(self, rows):
        self.text = "\n".join(json.dumps(row) for row in rows)

    def raise_for_status(self):
        return None


class DummyClient:
    calls = []

    def __init__(self, **kwargs):
        self.calls = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        DummyClient.calls = list(self.calls)
        return False

    async def post(self, endpoint, *, params):
        self.calls.append((endpoint, params))
        if "research_feature_vintages" in params["query"]:
            return DummyResponse([
                {
                    "instrument_id": "BTCUSDT", "horizon": "5m",
                    "episode_id": "live-session-1", "feature_name": "oi_z",
                    "domain": "derivatives", "feature_value": 1.5,
                    "observed_at": "2026-10-07 12:00:00.000",
                    "available_at": "2026-10-07 12:00:01.000",
                    "lineage_reference": "canon:1", "calculation_version": "oi-v1",
                    "quality_index": 0.96,
                }
            ])
        return DummyResponse([
            {
                "instrument_id": "BTCUSDT", "horizon": "5m", "episode_id": "live-session-1",
                "primary_regime": "TREND",
                "observed_at": "2026-10-07 12:00:02.000",
                "available_at": "2026-10-07 12:00:03.000",
                "model_version": "regime-prob-v1",
                "feature_snapshot_reference": "BTCUSDT:2026-10-07T12:00:02Z",
            }
        ])


def reader():
    return BeliefVintageReader("https://clickhouse.example.invalid", "market", "reader", "secret")


def test_exact_horizon_and_asof_parameterization(monkeypatch):
    monkeypatch.setattr(source.httpx, "AsyncClient", DummyClient)
    dataset = asyncio.run(
        reader().fetch_window(instrument_id="BTCUSDT", horizon="5m", start=START, cutoff=CUTOFF)
    )
    assert len(dataset.features) == len(dataset.regimes) == 1
    assert dataset.features[0].available_at.tzinfo == timezone.utc
    assert dataset.features[0].quality_index == pytest.approx(0.96)
    assert dataset.production_decision_authority is False
    assert len(DummyClient.calls) == 2
    for _, params in DummyClient.calls:
        assert params["param_instrument"] == "BTCUSDT"
        assert params["param_horizon"] == "5m"
        assert params["param_cutoff"] == CUTOFF.isoformat()
        assert "versioned_feature_values" not in params["query"]
        assert "regime_history" not in params["query"]
        assert "available_at <=" in params["query"]


def test_reject_unsafe_or_missing_lookback_specifications():
    with pytest.raises(ValueError, match="exact instrument"):
        asyncio.run(reader().fetch_window(instrument_id="", horizon="5m", start=START, cutoff=CUTOFF))
    with pytest.raises(ValueError, match="safe range"):
        asyncio.run(reader().fetch_window(instrument_id="BTCUSDT", horizon="5m", start=START, cutoff=CUTOFF,
                                          maximum_rows_per_table=10_000_000))
    with pytest.raises(ValueError, match="start must precede"):
        asyncio.run(reader().fetch_window(instrument_id="BTCUSDT", horizon="5m", start=CUTOFF, cutoff=START))


def test_reader_has_no_production_decision_authority():
    assert PRODUCTION_DECISION_AUTHORITY is False
