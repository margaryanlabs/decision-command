from datetime import datetime, timedelta, timezone
from decimal import Decimal

from veto_intelligence.cross_asset_transition_unwind_reobservation import (
    LiquiditySnapshot,
    evaluate_unwind_reobservation,
)


def snap(snapshot_id: str, seconds_ago: int, provenance: str):
    return LiquiditySnapshot(
        snapshot_id=snapshot_id,
        observed_at=datetime.now(timezone.utc) - timedelta(seconds=seconds_ago),
        visible_depth_usd=Decimal("100000"),
        recent_volume_usd=Decimal("200000"),
        spread_bps=Decimal("2"),
        expected_slippage_bps=Decimal("3"),
        provenance_hash=provenance,
    )


def test_fresh_unique_snapshot_allows_next_batch():
    result = evaluate_unwind_reobservation(snapshots=[snap("s1", 2, "p1")])
    assert result.state == "FRESH"
    assert result.allow_next_batch is True


def test_stale_snapshot_holds():
    result = evaluate_unwind_reobservation(snapshots=[snap("s1", 30, "p1")], max_age_seconds=15)
    assert result.state == "STALE"
    assert result.allow_next_batch is False


def test_reused_snapshot_id_is_contaminated():
    result = evaluate_unwind_reobservation(
        snapshots=[snap("s1", 4, "p1"), snap("s1", 2, "p2")]
    )
    assert result.state == "CONTAMINATED"
    assert result.allow_next_batch is False


def test_reused_provenance_is_contaminated():
    result = evaluate_unwind_reobservation(
        snapshots=[snap("s1", 4, "p1"), snap("s2", 2, "p1")]
    )
    assert result.state == "CONTAMINATED"


def test_no_snapshot_is_insufficient():
    result = evaluate_unwind_reobservation(snapshots=[])
    assert result.state == "INSUFFICIENT"
    assert result.allow_next_batch is False
