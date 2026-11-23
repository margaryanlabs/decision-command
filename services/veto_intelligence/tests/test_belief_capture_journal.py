from __future__ import annotations
from datetime import datetime, timedelta, timezone
import pytest
from veto_intelligence.belief_capture_journal import (
    make_research_capture, journal_row, verified_captures,
)

NOW = datetime(2026, 10, 8, 15, tzinfo=timezone.utc)
START = NOW - timedelta(seconds=30)
EVENT = NOW - timedelta(seconds=5)


def inp(**kw):
    value = dict(
        instrument_id="BTCUSDT", horizon="5m", episode_id="SESSION_A",
        regime="TREND", regime_model_version="regime-prob-v1",
        source_feature_reference="BTCUSDT:" + EVENT.isoformat(),
        event_observed_at=EVENT, collector_started_at=START, captured_at=NOW,
        features=[dict(
            name="oi_delta_pct", domain="derivatives", value=1.4,
            calculation_version="oi-v1", quality_index=0.9,
            observed_at=EVENT, lineage_references=["raw:BTCUSDT:1"],
        )],
    )
    value.update(kw)
    return value


def test_capture_roundtrip_and_real_availability():
    result = make_research_capture(**inp())
    restored = verified_captures([journal_row(result)], as_of=NOW)
    assert len(restored) == 1
    assert restored[0]["capture_id"] == result.capture_id
    assert restored[0]["features"][0]["available_at"] == NOW.isoformat()
    assert restored[0]["features"][0]["observed_at"] == EVENT.isoformat()
    assert restored[0]["production_decision_authority"] is False


def test_identical_at_least_once_retry_is_one_observation():
    capture = make_research_capture(**inp())
    assert len(verified_captures([journal_row(capture)] * 3, as_of=NOW)) == 1


def test_retry_under_new_publication_clock_quarantined():
    first = make_research_capture(**inp())
    retry = make_research_capture(**inp(captured_at=NOW + timedelta(seconds=2)))
    assert first.capture_id == retry.capture_id
    assert first.payload_sha256 != retry.payload_sha256
    with pytest.raises(ValueError, match="conflicting versions"):
        verified_captures([journal_row(first), journal_row(retry)], as_of=NOW + timedelta(minutes=1))


def test_no_historical_backfill():
    with pytest.raises(ValueError, match="pre-collector"):
        make_research_capture(**inp(event_observed_at=START - timedelta(seconds=1)))


def test_future_event_unavailable():
    with pytest.raises(ValueError, match="future market event"):
        make_research_capture(**inp(event_observed_at=NOW + timedelta(seconds=1)))


def test_lineage_is_mandatory():
    obj = inp()
    obj["features"][0]["lineage_references"] = []
    with pytest.raises(ValueError, match="lineage"):
        make_research_capture(**obj)


def test_empty_features_cannot_fabricate_training_sample():
    with pytest.raises(ValueError, match="no truly provenanced"):
        make_research_capture(**inp(features=[]))


def test_payload_checksum_catches_modified_label():
    record = journal_row(make_research_capture(**inp()))
    record["payload_json"] = record["payload_json"].replace("TREND", "RANGE")
    with pytest.raises(ValueError, match="checksum"):
        verified_captures([record], as_of=NOW)


def test_future_label_is_not_scored_in_historical_replay():
    record = journal_row(make_research_capture(**inp()))
    with pytest.raises(ValueError, match="future"):
        verified_captures([record], as_of=NOW - timedelta(seconds=1))


def test_nonfinite_feature_is_rejected():
    obj = inp()
    obj["features"][0]["value"] = float("nan")
    with pytest.raises(ValueError, match="numeric"):
        make_research_capture(**obj)


def test_forged_clickhouse_index_metadata_fails_closed():
    record = journal_row(make_research_capture(**inp()))
    record["instrument_id"] = "ETHUSDT"
    with pytest.raises(ValueError, match="indexed"):
        verified_captures([record], as_of=NOW)


def test_unbound_reference_rejected():
    with pytest.raises(ValueError, match="source reference"):
        make_research_capture(**inp(source_feature_reference="BTCUSDT:2026-01-01"))


def test_feature_order_is_canonical_and_hash_stable():
    first = inp()
    feature_b = dict(
        name="flow", domain="flow", value=0.2,
        calculation_version="flow-v1", quality_index=0.8,
        observed_at=EVENT, lineage_references=["raw:BTCUSDT:2"],
    )
    original = first["features"] + [feature_b]
    first["features"] = original
    second = dict(first, features=list(reversed(original)))
    assert make_research_capture(**first).payload_sha256 == make_research_capture(**second).payload_sha256
