from __future__ import annotations

from veto_intelligence.data_asset_reconciler import recent_raw_quality_detail


def test_recent_raw_quality_reports_duplicates_and_continuity():
    detail = recent_raw_quality_detail(
        {
            "recent_rows": 1000,
            "unique_fingerprints": 990,
            "malformed_events": 2,
            "future_timestamp_events": 1,
            "clock_inversion_events": 3,
            "observed_minutes": 59,
            "first_event_at": "2026-09-28 07:00:00.000",
            "last_event_at": "2026-09-28 07:59:30.000",
        },
        feed="order_book_update",
    )

    assert detail["duplicate_events_estimate"] == 10
    assert detail["duplicate_rate_estimate"] == 0.01
    assert detail["malformed_events"] == 2
    assert detail["future_timestamp_events"] == 1
    assert detail["clock_inversion_events"] == 3
    assert detail["observed_minutes"] == 59
    assert detail["expected_minutes"] == 60
    assert detail["continuity_ratio"] == round(59 / 60, 6)


def test_sparse_feed_does_not_claim_minute_continuity():
    detail = recent_raw_quality_detail(
        {
            "recent_rows": 2,
            "unique_fingerprints": 2,
            "malformed_events": 0,
            "future_timestamp_events": 0,
            "clock_inversion_events": 0,
            "observed_minutes": 2,
            "first_event_at": "2026-09-28 07:00:00.000",
            "last_event_at": "2026-09-28 07:30:00.000",
        },
        feed="funding",
    )

    assert detail["duplicate_events_estimate"] == 0
    assert detail["duplicate_rate_estimate"] == 0.0
    assert detail["observed_minutes"] is None
    assert detail["expected_minutes"] is None
    assert detail["continuity_ratio"] is None


def test_empty_recent_window_does_not_fake_zero_rate():
    detail = recent_raw_quality_detail(
        {
            "recent_rows": 0,
            "unique_fingerprints": 0,
            "malformed_events": 0,
            "future_timestamp_events": 0,
            "clock_inversion_events": 0,
            "observed_minutes": 0,
            "first_event_at": None,
            "last_event_at": None,
        },
        feed="trade",
    )

    assert detail["duplicate_events_estimate"] == 0
    assert detail["duplicate_rate_estimate"] is None
    assert detail["continuity_ratio"] is None



def test_snapshot_feed_does_not_claim_minute_continuity():
    detail = recent_raw_quality_detail(
        {
            "recent_rows": 11,
            "unique_fingerprints": 11,
            "malformed_events": 0,
            "future_timestamp_events": 0,
            "clock_inversion_events": 0,
            "observed_minutes": 7,
            "first_event_at": "2026-09-28 07:00:00.000",
            "last_event_at": "2026-09-28 07:48:00.000",
        },
        feed="order_book_snapshot",
    )

    assert detail["duplicate_events_estimate"] == 0
    assert detail["observed_minutes"] is None
    assert detail["expected_minutes"] is None
    assert detail["continuity_ratio"] is None
