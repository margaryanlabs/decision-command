from datetime import datetime, timedelta, timezone
from veto_intelligence.cross_asset_identity_transition_fencing import TransitionLease, learning_write_allowed, validate_transition_fence

NOW = datetime(2026, 8, 18, 17, 0, tzinfo=timezone.utc)


def lease(owner="worker-a", epoch=3, expires=10, prov="p3", key="BTC|BINANCE|FOMC|THIN|US"):
    return TransitionLease(key, owner, epoch, NOW + timedelta(seconds=expires), prov)


def test_current_owner_can_write():
    r = validate_transition_fence(presented=lease(), authoritative=lease(), now=NOW)
    assert r.state == "OWNER" and r.write_allowed


def test_old_worker_is_fenced_after_new_owner_epoch():
    r = validate_transition_fence(presented=lease("worker-a", 3, prov="old"), authoritative=lease("worker-b", 4, prov="new"), now=NOW)
    assert r.state == "STALE_OWNER" and not r.write_allowed


def test_same_epoch_wrong_owner_is_stale():
    r = validate_transition_fence(presented=lease("worker-a"), authoritative=lease("worker-b"), now=NOW)
    assert r.state == "STALE_OWNER"


def test_expired_lease_cannot_write():
    r = validate_transition_fence(presented=lease(expires=-1), authoritative=lease(expires=-1), now=NOW)
    assert r.state == "EXPIRED"


def test_future_epoch_is_blocked():
    r = validate_transition_fence(presented=lease(epoch=5), authoritative=lease(epoch=4), now=NOW)
    assert r.state == "BLOCKED"


def test_learning_data_requires_active_identity_current_epoch():
    assert learning_write_allowed(identity_epoch=4, authoritative_epoch=4, identity_active=True)
    assert not learning_write_allowed(identity_epoch=3, authoritative_epoch=4, identity_active=True)
    assert not learning_write_allowed(identity_epoch=4, authoritative_epoch=4, identity_active=False)
