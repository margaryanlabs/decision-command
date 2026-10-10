"""Alpha Factory read-only watch: no data is never mistaken for model alpha."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest

from veto_intelligence.alpha_factory_admission_watch import (
    MAX_SAMPLE, MIN_SAMPLE, classify_coverage, last_complete_window,
    watch_receipt, VERSION, SCAN,
)

START = datetime(2026, 10, 10, 12, tzinfo=timezone.utc)
END = START + timedelta(hours=3)


def sample(**updates):
    row = {
        "observations": 1000,
        "enter_n": 0,
        "wait_n": 998,
        "veto_n": 2,
        "unknown_n": 0,
        "score_below_default_64_n": 1000,
        "missing_forecast_n": 550,
        "below_cost_hurdle_n": 450,
        "incomplete_evidence_n": 550,
        "degraded_data_n": 100,
        "truncated": False,
        "latest_event_at": END - timedelta(minutes=3),
        "earliest_event_at": START + timedelta(minutes=2),
        "mean_score": Decimal("46.027"),
    }
    row.update(updates)
    return row


def test_default_replay_coverage_is_always_no_trade_review():
    result = classify_coverage(sample(), START, END)
    assert result["protocol"] == VERSION
    assert result["status"] == "LOW_ACTIONABILITY_RESEARCH_REVIEW"
    assert result["human_review"] is True
    assert result["trade_permission"] == "NONE"
    assert result["model_promotion"] == "BLOCKED"
    assert result["changing_policy"] == "PROHIBITED"
    assert result["independent_sample"] is False
    assert result["current_default_reference_score"] == 64
    assert result["counts"]["enter_n"] == 0
    assert result["mean_score"] == pytest.approx(46.027)
    first = watch_receipt(result)
    assert first.kind == "ADVERSARIAL_REVIEW"
    assert first == watch_receipt(result)
    assert first.dataset_sha256 is None
    assert first.payload["manifest_sha256"]
    assert first.idempotency_key.startswith("AF-COVERAGE-")


def test_research_source_absence_fails_closed_without_fabricating_scores():
    row = sample(**{k: 0 for k in ("observations", "enter_n", "wait_n", "veto_n",
        "unknown_n", "score_below_default_64_n", "missing_forecast_n", "below_cost_hurdle_n",
        "incomplete_evidence_n", "degraded_data_n")})
    row.update(mean_score=None,latest_event_at=None,earliest_event_at=None)
    result = classify_coverage(row,START,END)
    assert result["status"] == "NO_DATA_IN_WINDOW"
    assert result["human_review"] is True
    assert watch_receipt(result).kind == "SOURCE_UNAVAILABLE"


def test_capped_sample_stays_explicit_and_never_equated_to_entire_population():
    result = classify_coverage(sample(observations=10000,wait_n=9998,veto_n=2,
                                      score_below_default_64_n=10000,
                                      truncated=True,missing_forecast_n=5000,
                                      below_cost_hurdle_n=5000,
                                      incomplete_evidence_n=5000,
                                      degraded_data_n=1200), START, END)
    assert result["status"] == "CAPPED_LOW_ACTIONABILITY"
    assert result["potentially_truncated"] is True
    assert result["human_review"] is True


def test_mixed_and_small_samples_are_non_authoritative():
    mixed = sample(enter_n=50,wait_n=948,veto_n=2,
                   score_below_default_64_n=800)
    result = classify_coverage(mixed,START,END)
    assert result["status"] == "MIXED_ADMISSION_OBSERVATIONS"
    assert result["human_review"] is False
    small = sample(observations=49,wait_n=47,veto_n=2,score_below_default_64_n=49,
                   missing_forecast_n=23,below_cost_hurdle_n=26,incomplete_evidence_n=23,
                   degraded_data_n=10)
    assert classify_coverage(small,START,END)["status"] == "INSUFFICIENT_EVIDENCE"


@pytest.mark.parametrize("change", [
    {"observations": True},
    {"enter_n": -1},
    {"enter_n": 10},
    {"unknown_n": 1},
    {"missing_forecast_n": MAX_SAMPLE + 1},
    {"score_below_default_64_n": 1001},
    {"truncated": "false"},
    {"latest_event_at": datetime(2026, 10, 10, 16, tzinfo=timezone.utc)},
    {"latest_event_at": datetime(2026, 10, 10, 14)},
    {"mean_score": 101},
])
def test_forged_counter_or_out_of_window_readings_are_refused(change):
    with pytest.raises(ValueError):
        classify_coverage(sample(**change),START,END)


def test_fixed_three_hour_utc_alignment_is_deterministic():
    begin,end=last_complete_window(datetime(2026,10,10,15,39,tzinfo=timezone.utc))
    assert begin == START
    assert end == END
    with pytest.raises(ValueError):
        last_complete_window(datetime(2026,10,10,15,39))


def test_source_query_is_fixed_read_only_and_bounded_by_event_time_and_creation_time():
    query = SCAN.lower()
    assert "select" in query
    assert "limit 10001" in query
    assert "limit 10000" in query
    assert "created_at >= $1" in query and "created_at < $2" in query
    assert "event_ts >= $1" in query and "event_ts < $2" in query
    assert "model_version='admission-v0.3-empirical-edge'" in query
    assert all(bad not in query for bad in ("delete from","insert into","update veto.","drop table"))
