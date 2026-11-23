from __future__ import annotations

from datetime import datetime, timedelta, timezone
from dataclasses import replace
import sqlite3

import pytest

from veto_intelligence.belief_capture_journal import make_research_capture
from veto_intelligence.belief_capture_outbox import CaptureOutbox

NOW = datetime(2026, 10, 8, 15, tzinfo=timezone.utc)
EVENT = NOW - timedelta(seconds=3)


def captured(*, at=NOW):
    return make_research_capture(
        instrument_id="BTCUSDT", horizon="5m", episode_id="btc_session_1",
        regime="TREND", regime_model_version="regime-prob-v1",
        source_feature_reference=f"BTCUSDT:{EVENT.isoformat()}",
        event_observed_at=EVENT, collector_started_at=NOW-timedelta(seconds=20),
        captured_at=at,
        features=[{
            "name": "order_flow_imbalance", "domain": "flow",
            "value": 0.8, "observed_at": EVENT,
            "calculation_version": "flow-v1",
            "lineage_references": ["raw:venue:btc:1"], "quality_index": 0.95,
        }],
    )


def test_capture_is_frozen_and_recovered_after_restart(tmp_path):
    path = tmp_path / "veto-outbox.sqlite3"
    capture = captured()
    with CaptureOutbox(path) as outbox:
        assert outbox.freeze(capture) is True
        assert outbox.freeze(capture) is False
        assert outbox.stats().pending == 1
    with CaptureOutbox(path) as outbox:
        entries = outbox.pending()
        assert len(entries) == 1
        assert entries[0].capture_id == capture.capture_id
        assert entries[0].payload_sha256 == capture.payload_sha256
        assert entries[0].payload_json == capture.payload_json
        assert outbox.delivered(entries[0]) is True
        assert outbox.delivered(entries[0]) is False
    with CaptureOutbox(path) as outbox:
        assert outbox.stats().pending == 0
        assert outbox.stats().delivered == 1
        assert outbox.pending() == ()


def test_second_publication_time_cannot_mutate_existing_capture(tmp_path):
    first = captured()
    conflict = captured(at=NOW+timedelta(seconds=1))
    assert first.capture_id == conflict.capture_id
    assert first.payload_sha256 != conflict.payload_sha256
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        outbox.freeze(first)
        with pytest.raises(ValueError, match="conflicting repeated capture"):
            outbox.freeze(conflict)
        assert outbox.pending()[0].payload_sha256 == first.payload_sha256


def test_failed_network_send_remains_pending(tmp_path):
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        outbox.freeze(captured())
        assert outbox.stats().pending == 1


def test_cannot_acknowledge_unsent_capture(tmp_path):
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        with pytest.raises(ValueError, match="unknown/changed"):
            outbox.delivered(captured())


def test_outbox_checksum_detects_local_corruption(tmp_path):
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        capture = captured()
        outbox.freeze(capture)
        outbox._db.execute(
            "UPDATE capture_outbox SET payload_sha256=? WHERE capture_id=?",
            ("0" * 64, capture.capture_id),
        )
        with pytest.raises(ValueError, match="identity mismatch"):
            outbox.pending()


def test_outbox_never_allocates_trading_authority(tmp_path):
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        assert outbox.stats().production_decision_authority is False
        with pytest.raises(ValueError, match="1..1000"):
            outbox.pending(limit=1001)


def test_volatile_in_memory_outbox_is_disallowed():
    with pytest.raises(ValueError, match="volatile"):
        CaptureOutbox(":memory:")


def test_atomic_capture_authority_false_even_on_recovery(tmp_path):
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        outbox.freeze(captured())
        restored = outbox.pending()[0]
        assert restored.production_decision_authority is False


def test_successful_flush_acknowledges_frozen_capture(tmp_path, monkeypatch):
    import asyncio
    import veto_intelligence.belief_vintage_publisher as publisher_module
    from veto_intelligence.belief_capture_outbox import flush_research_capture_outbox

    sent = []
    async def accepted(_publisher, frozen):
        sent.append(frozen.payload_sha256)
    monkeypatch.setattr(publisher_module, "publish_frozen_atomic_capture", accepted)
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        frozen = captured()
        outbox.freeze(frozen)
        result = asyncio.run(flush_research_capture_outbox(outbox, object()))
        assert result.acknowledged == 1
        assert result.still_pending == 0
        assert sent == [frozen.payload_sha256]
        again = asyncio.run(flush_research_capture_outbox(outbox, object()))
        assert again.acknowledged == 0


def test_failed_flush_keeps_exact_frozen_capture_for_retry(tmp_path, monkeypatch):
    import asyncio
    import veto_intelligence.belief_vintage_publisher as publisher_module
    from veto_intelligence.belief_capture_outbox import flush_research_capture_outbox

    async def network_failure(_publisher, frozen):
        raise ConnectionError("simulated research-network-outage")
    monkeypatch.setattr(publisher_module, "publish_frozen_atomic_capture", network_failure)
    with CaptureOutbox(tmp_path / "outbox.db") as outbox:
        frozen = captured()
        outbox.freeze(frozen)
        with pytest.raises(ConnectionError, match="research-network"):
            asyncio.run(flush_research_capture_outbox(outbox, object()))
        assert outbox.stats().pending == 1
        assert outbox.pending()[0].payload_sha256 == frozen.payload_sha256
