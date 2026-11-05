import inspect

from veto_intelligence.admission_edge_forecast import (
    ADMISSION_MODEL_VERSION,
    COHORT_EDGE_VERSION,
    EDGE_TRAINING_MODEL_VERSION,
    EMPIRICAL_EDGE_VERSION,
    AdmissionEdgeForecaster,
    _BucketStats,
    _CohortStats,
    directional_strength,
    forecast_from_cohort_stats,
    forecast_from_stats,
    strength_bucket,
)


def test_directional_strength_matches_admission_factor_mix():
    value = directional_strength({
        "microstructure": 10.0,
        "crowding": 20.0,
        "macro": -5.0,
        "positioning": 15.0,
    })
    assert round(value, 4) == 7.7


def test_strength_bucket_floors_negative_values():
    assert strength_bucket(19.9) == 10.0
    assert strength_bucket(0.0) == 0.0
    assert strength_bucket(-0.1) == -10.0
    assert strength_bucket(-10.0) == -10.0


def test_long_forecast_uses_conservative_lower_bound():
    stats = _BucketStats(
        symbol="BTC",
        regime="TREND",
        direction="long",
        strength_bucket=10.0,
        sample_size=400,
        mean_gross_bps=8.0,
        median_gross_bps=7.0,
        sd_gross_bps=10.0,
    )
    result = forecast_from_stats(stats, direction="LONG", minimum_sample=100)
    assert result.available is True
    assert result.lower_95_bps is not None and 7.0 < result.lower_95_bps < 7.1
    assert result.directional_edge_bps == 7.0
    assert result.market_edge_bps == result.directional_edge_bps


def test_short_forecast_maps_directional_edge_back_to_negative_market_return():
    stats = _BucketStats(
        symbol="ETH",
        regime="HIGH_VOL",
        direction="short",
        strength_bucket=10.0,
        sample_size=400,
        mean_gross_bps=8.0,
        median_gross_bps=7.0,
        sd_gross_bps=10.0,
    )
    result = forecast_from_stats(stats, direction="SHORT", minimum_sample=100)
    assert result.available is True
    assert result.directional_edge_bps is not None and result.directional_edge_bps > 0
    assert result.market_edge_bps == -result.directional_edge_bps


def test_sufficient_negative_history_is_observed_not_missing():
    stats = _BucketStats(
        symbol="SOL",
        regime="RANGE",
        direction="long",
        strength_bucket=0.0,
        sample_size=500,
        mean_gross_bps=-2.0,
        median_gross_bps=-1.5,
        sd_gross_bps=8.0,
    )
    result = forecast_from_stats(stats, direction="LONG", minimum_sample=100)
    assert result.available is True
    assert result.market_edge_bps is not None and result.market_edge_bps < 0
    assert result.reason == "OBSERVED_COUNTERFACTUAL_EDGE"


def test_undersampled_history_fails_closed():
    stats = _BucketStats(
        symbol="BTC",
        regime="TREND",
        direction="long",
        strength_bucket=10.0,
        sample_size=99,
        mean_gross_bps=12.0,
        median_gross_bps=10.0,
        sd_gross_bps=5.0,
    )
    result = forecast_from_stats(stats, direction="LONG", minimum_sample=100)
    assert result.available is False
    assert result.market_edge_bps is None
    assert result.reason == "INSUFFICIENT_EMPIRICAL_SAMPLE"


def test_lookup_distinguishes_cache_warming_from_true_history_miss():
    forecaster = AdmissionEdgeForecaster()
    warming = forecaster.lookup(
        symbol="BTC",
        regime="TREND",
        direction="LONG",
        factors={"microstructure": 0.0},
    )
    assert warming.reason == "EMPIRICAL_EDGE_CACHE_WARMING"

    forecaster._loaded_once = True
    missing = forecaster.lookup(
        symbol="BTC",
        regime="TREND",
        direction="LONG",
        factors={"microstructure": 0.0},
    )
    assert missing.reason == "NO_MATCHING_HISTORY"


def test_cohort_short_forecast_uses_same_conservative_sign_contract():
    stats = _CohortStats(
        symbol="AVAX",
        regime="UNKNOWN",
        direction="short",
        crowding_bucket=0.0,
        positioning_bucket=20.0,
        sample_size=150,
        mean_gross_bps=18.0,
        median_gross_bps=9.5,
        sd_gross_bps=8.0,
    )
    result = forecast_from_cohort_stats(
        stats,
        direction="SHORT",
        minimum_sample=100,
        regime="UNKNOWN",
        crowding_bucket=0.0,
        positioning_bucket=20.0,
    )
    assert result.available is True
    assert result.directional_edge_bps is not None and result.directional_edge_bps > 0
    assert result.market_edge_bps == -result.directional_edge_bps
    assert result.crowding_bucket == 0.0
    assert result.positioning_bucket == 20.0
    assert result.reason == "OBSERVED_COHORT_COUNTERFACTUAL_EDGE"


def test_cohort_lookup_is_bucketed_by_crowding_and_positioning():
    forecaster = AdmissionEdgeForecaster()
    forecaster._loaded_once = True
    forecaster._cohort_buckets[("SOL", "UNKNOWN", "short", 0.0, 20.0)] = _CohortStats(
        symbol="SOL",
        regime="UNKNOWN",
        direction="short",
        crowding_bucket=0.0,
        positioning_bucket=20.0,
        sample_size=120,
        mean_gross_bps=8.0,
        median_gross_bps=6.0,
        sd_gross_bps=4.0,
    )
    result = forecaster.lookup_cohort(
        symbol="SOL",
        regime="UNKNOWN",
        direction="SHORT",
        factors={"crowding": 7.0, "positioning": 29.0},
    )
    assert result.available is True
    assert result.sample_size == 120
    assert result.crowding_bucket == 0.0
    assert result.positioning_bucket == 20.0


def test_cohort_lookup_fails_closed_when_bucket_is_missing():
    forecaster = AdmissionEdgeForecaster()
    forecaster._loaded_once = True
    result = forecaster.lookup_cohort(
        symbol="BTC",
        regime="TREND",
        direction="LONG",
        factors={"crowding": 11.0, "positioning": -21.0},
    )
    assert result.available is False
    assert result.reason == "NO_MATCHING_COHORT_HISTORY"



def test_empirical_edge_trains_on_active_admission_stream():
    assert EDGE_TRAINING_MODEL_VERSION == ADMISSION_MODEL_VERSION
    assert EMPIRICAL_EDGE_VERSION == "empirical-admission-edge-v2"
    assert COHORT_EDGE_VERSION == "empirical-admission-cohort-v2"


def test_refresh_query_is_bounded_to_recent_eligible_history():
    source = inspect.getsource(AdmissionEdgeForecaster._refresh)
    assert "admission_edge_training_facts" in source
    assert "order by event_ts desc,replay_id desc" in source.lower()
    assert "select * from coarse" in source.lower()
    assert "union all" in source.lower()
    assert "limit $5" in source.lower()
    assert "self.history_limit" in source


def test_history_limit_cannot_be_smaller_than_sample_gate():
    try:
        AdmissionEdgeForecaster(minimum_sample=100, history_limit=99)
    except ValueError as exc:
        assert "history_limit" in str(exc)
    else:
        raise AssertionError("expected history_limit validation")



def test_default_history_limit_is_bounded_for_runtime_refresh():
    forecaster = AdmissionEdgeForecaster()
    assert forecaster.history_limit == 20_000



def test_refresh_does_not_rescan_heavy_replay_json():
    source = inspect.getsource(AdmissionEdgeForecaster._refresh)
    assert "admission_edge_training_facts" in source
    assert "admission_replay_snapshots" not in source
    assert "evidence#>>" not in source



def test_default_refresh_waits_for_live_startup_warmup():
    forecaster = AdmissionEdgeForecaster()
    assert forecaster.refresh_seconds == 900.0
    assert forecaster.initial_warmup_seconds == 90.0
    forecaster.schedule_refresh(object())
    assert forecaster._refresh_task is None
