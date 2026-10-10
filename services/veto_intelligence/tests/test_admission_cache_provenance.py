"""VETO empirical cache provenance: aggregate fingerprints, not raw history attestation."""
from datetime import datetime, timezone, timedelta
from dataclasses import replace
import inspect

import pytest

from veto_intelligence.admission_edge_forecast import (
    AdmissionEdgeForecaster,
    _BucketStats,
    _CohortStats,
    _aggregate_cache_provenance,
)

UTC = timezone.utc
TIME = datetime(2026, 10, 11, 0, 1, tzinfo=UTC)
SOURCE_RESOLVED = TIME-timedelta(minutes=10)
SOURCE_MATERIALIZED = TIME-timedelta(minutes=9)


def _row(*, kind="coarse", sample=240, median=5.7):
    return {
        "bucket_kind":kind,
        "symbol":"BTC","regime":"TREND","direction":"long",
        "strength_bucket":0.0 if kind=="coarse" else None,
        "crowding_bucket":0.0 if kind=="cohort" else None,
        "positioning_bucket":10.0 if kind=="cohort" else None,
        "sample_size":sample,
        "mean_gross_bps":6.8,
        "median_gross_bps":median,
        "sd_gross_bps":7.1,
        "source_fact_count":4000,
        "source_max_resolved_at":SOURCE_RESOLVED,
        "source_max_materialized_at":SOURCE_MATERIALIZED,
        "source_query_utc":TIME,
    }


def test_aggregate_digest_deterministic_independent_of_pg_row_order():
    rows=[_row(),{**_row(), "symbol":"ETH", "direction":"short"}]
    a=_aggregate_cache_provenance(rows,"coarse")
    b=_aggregate_cache_provenance(list(reversed(rows)),"coarse")
    assert a["aggregate_sha256"] == b["aggregate_sha256"]
    assert len(a["aggregate_sha256"])==64
    assert a["source_fact_count"]==4000
    assert a["aggregate_bucket_count"]==2
    assert a["source_max_resolved_at_utc"]==SOURCE_RESOLVED.isoformat()
    assert a["source_max_materialized_at_utc"]==SOURCE_MATERIALIZED.isoformat()
    assert a["query_utc"]==TIME.isoformat()
    assert a["attestation_level"]=="AGGREGATE_ONLY_RAW_FACTS_UNATTESTED"


def test_changed_bucket_or_selected_source_time_changes_digest():
    baseline=_aggregate_cache_provenance([_row()],"coarse")
    changed=_aggregate_cache_provenance([_row(median=5.8)],"coarse")
    different_population=_aggregate_cache_provenance([_row(sample=241)],"coarse")
    changed_source_time=_aggregate_cache_provenance(
        [{**_row(), "source_max_resolved_at":SOURCE_RESOLVED+timedelta(seconds=1)}],"coarse")
    assert len({v["aggregate_sha256"] for v in (baseline,changed,different_population,changed_source_time)})==4


def test_missing_aggregate_kind_does_not_invent_evidence():
    with pytest.raises(ValueError, match="absent aggregate cache"):
        _aggregate_cache_provenance([_row(kind="coarse")],"cohort")
    with pytest.raises(ValueError,match="timezone"):
        _aggregate_cache_provenance([{**_row(),"source_query_utc":TIME.replace(tzinfo=None)}],"coarse")



def test_future_dated_materialization_and_unresolved_source_order_are_refused():
    bad_future={**_row(),"source_max_materialized_at":TIME+timedelta(seconds=1)}
    with pytest.raises(ValueError,match="point-in-time ordering"):
        _aggregate_cache_provenance([bad_future],"coarse")
    bad_order={**_row(),"source_max_resolved_at":TIME-timedelta(seconds=8),
               "source_max_materialized_at":TIME-timedelta(seconds=10)}
    with pytest.raises(ValueError,match="point-in-time ordering"):
        _aggregate_cache_provenance([bad_order],"coarse")
    missing_resolution={**_row(),"source_max_resolved_at":None}
    with pytest.raises(ValueError,match="Cannot time-verify"):
        _aggregate_cache_provenance([missing_resolution],"coarse")


def test_forecast_serialization_includes_exact_aggregate_snapshot_without_claiming_raw_source():
    forecaster=AdmissionEdgeForecaster()
    unattested=forecaster.lookup(symbol="BTC",regime="TREND",direction="LONG",factors={})
    assert unattested.cache_aggregate_sha256 is None
    assert unattested.cache_attestation_level=="NOT_ATTESTED"

    metadata=_aggregate_cache_provenance([_row()],"coarse")
    forecaster._cache_provenance["coarse"]=metadata
    forecaster._loaded_once=True
    forecaster._buckets[("BTC","TREND","long",0.0)]=_BucketStats(
        symbol="BTC",regime="TREND",direction="long",strength_bucket=0.0,
        sample_size=240,mean_gross_bps=6.8,median_gross_bps=5.7,sd_gross_bps=7.1)
    estimate=forecaster.lookup(symbol="BTC",regime="TREND",direction="LONG",factors={})
    assert estimate.available is True
    assert estimate.cache_aggregate_sha256==metadata["aggregate_sha256"]
    assert estimate.cache_attestation_level=="AGGREGATE_ONLY_RAW_FACTS_UNATTESTED"
    assert estimate.cache_source_fact_count==4000
    assert estimate.cache_refreshed_at_utc==TIME.isoformat()
    assert estimate.forecast_lookup_at_utc is not None
    assert datetime.fromisoformat(estimate.forecast_lookup_at_utc).tzinfo is not None
    source=estimate.to_dict()
    assert source["market_edge_bps"]==estimate.market_edge_bps
    assert source["cache_aggregate_sha256"]==metadata["aggregate_sha256"]
    assert "cache_latest_source_resolved_at_utc" in source
    assert "cache_latest_source_materialized_at_utc" in source


def test_missing_bucket_with_a_loaded_cache_keeps_trace_of_which_cached_snapshot_was_consulted():
    forecaster=AdmissionEdgeForecaster()
    forecaster._loaded_once=True
    digest=_aggregate_cache_provenance([_row()],"coarse")
    forecaster._cache_provenance["coarse"]=digest
    missing=forecaster.lookup(symbol="DOGE",regime="TREND",direction="LONG",factors={})
    assert missing.available is False
    assert missing.reason=="NO_MATCHING_HISTORY"
    assert missing.cache_aggregate_sha256==digest["aggregate_sha256"]
    assert missing.market_edge_bps is None


def test_coarse_and_cohort_snapshots_cannot_be_falsely_conflated():
    forecaster=AdmissionEdgeForecaster()
    forecaster._loaded_once=True
    coarse=_aggregate_cache_provenance([_row()],"coarse")
    cohort=_aggregate_cache_provenance([_row(kind="cohort")],"cohort")
    forecaster._cache_provenance.update({"coarse":coarse, "cohort":cohort})
    forecaster._cohort_buckets[("BTC","TREND","long",0.0,10.0)]=_CohortStats(
        symbol="BTC",regime="TREND",direction="long",
        crowding_bucket=0.0,positioning_bucket=10.0,
        sample_size=240,mean_gross_bps=6.8,median_gross_bps=5.7,sd_gross_bps=7.1)
    observed=forecaster.lookup_cohort(
        symbol="BTC",regime="TREND",direction="LONG",
        factors={"crowding":0.0,"positioning":15.0})
    assert observed.available is True
    assert observed.cache_aggregate_sha256==cohort["aggregate_sha256"]
    assert observed.cache_aggregate_sha256!=coarse["aggregate_sha256"]


def test_cache_metadata_added_without_changing_admission_edge_math():
    forecaster=AdmissionEdgeForecaster()
    stats=_BucketStats("BTC","TREND","long",0.0,240,6.8,5.7,7.1)
    forecaster._buckets[("BTC","TREND","long",0.0)]=stats
    forecaster._loaded_once=True
    first=forecaster.lookup(symbol="BTC",regime="TREND",direction="LONG",factors={})
    forecaster._cache_provenance["coarse"]=_aggregate_cache_provenance([_row()],"coarse")
    second=forecaster.lookup(symbol="BTC",regime="TREND",direction="LONG",factors={})
    assert first.available==second.available
    assert first.directional_edge_bps==second.directional_edge_bps
    assert first.market_edge_bps==second.market_edge_bps
    assert first.sample_size==second.sample_size
    assert first.reason==second.reason


def test_source_query_collects_time_bounds_but_does_not_claim_raw_fact_hashing():
    code=inspect.getsource(AdmissionEdgeForecaster._refresh)
    assert "source_resolved_at" in code
    assert "materialized_at" in code
    assert "statement_timestamp()" in code
    assert "source_max_resolved_at" in code
    assert "source_max_materialized_at" in code
    assert "limit $5" in code
    assert "self._cache_provenance" in code
    assert "async with pool.acquire()" in code
