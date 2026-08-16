from datetime import datetime, timedelta, timezone

from veto_intelligence.cross_asset_change_canary_reentry import assess_canary_reentry

NOW = datetime(2026, 8, 16, 12, 0, tzinfo=timezone.utc)


def test_recent_rollback_enforces_cooldown():
    r = assess_canary_reentry(change_id="c1", rollback_at=NOW - timedelta(hours=2), now=NOW, fresh_shadow_episodes=100, independent_windows=8, provenance_valid=True, safety_revalidated=True)
    assert r.state == "COOLDOWN"
    assert r.max_allocation == 0


def test_fresh_shadow_requalification_required():
    r = assess_canary_reentry(change_id="c1", rollback_at=NOW - timedelta(hours=8), now=NOW, fresh_shadow_episodes=20, independent_windows=2, provenance_valid=True, safety_revalidated=True)
    assert r.state == "SHADOW_REQUALIFY"
    assert r.max_allocation == 0


def test_ready_only_after_cooldown_and_fresh_evidence():
    r = assess_canary_reentry(change_id="c1", rollback_at=NOW - timedelta(hours=8), now=NOW, fresh_shadow_episodes=60, independent_windows=5, provenance_valid=True, safety_revalidated=True)
    assert r.state == "READY"
    assert r.max_allocation == 0


def test_bad_provenance_blocks_reentry():
    r = assess_canary_reentry(change_id="c1", rollback_at=NOW - timedelta(days=1), now=NOW, fresh_shadow_episodes=100, independent_windows=8, provenance_valid=False, safety_revalidated=True)
    assert r.state == "BLOCKED"
