from veto_intelligence.admission_edge_forecast import (
    AdmissionEdgeForecaster,
    _BucketStats,
    directional_strength,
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
