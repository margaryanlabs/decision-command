from datetime import datetime, timezone

from veto_intelligence.proof_pipeline import _db_ts, _iso_ts


def test_timestamp_normalization_roundtrip():
    value = datetime(2026, 8, 13, 12, 0, tzinfo=timezone.utc)
    iso = _iso_ts(value)
    assert iso.startswith("2026-08-13T12:00:00")
    assert _db_ts(iso) == value
