from datetime import datetime, timedelta, timezone

from veto_intelligence.cross_asset_policy_learning_decay import PolicyLearningObservation, assess_policy_learning_decay

NOW = datetime(2026, 8, 17, 12, 0, tzinfo=timezone.utc)


def obs(i, days_ago, driver="ROUTING_BENEFIT", severe=False):
    return PolicyLearningObservation(f"g{i}", NOW - timedelta(days=days_ago), driver, severe, f"p{i}")


def test_old_failures_decay_and_restrict_moves_only_to_adapt():
    xs = [obs(i, 20 + i, "MARKET_IMPACT", True) for i in range(4)] + [obs(10+i, i/10, "ROUTING_BENEFIT") for i in range(8)]
    r = assess_policy_learning_decay(xs, prior_state="RESTRICT", now=NOW)
    assert r.state == "ADAPT"
    assert r.participation_multiplier == 0.75


def test_restrict_cannot_jump_directly_to_stable():
    xs = [obs(i, 30+i, "MARKET_IMPACT") for i in range(2)] + [obs(10+i, i/20, "ROUTING_BENEFIT") for i in range(15)]
    r = assess_policy_learning_decay(xs, prior_state="RESTRICT", now=NOW)
    assert r.state == "ADAPT"


def test_adapt_requires_long_clean_streak_for_stable():
    xs = [obs(i, 30+i, "RECOVERY") for i in range(2)] + [obs(10+i, i/20, "ROUTING_BENEFIT") for i in range(14)]
    r = assess_policy_learning_decay(xs, prior_state="ADAPT", now=NOW)
    assert r.state == "STABLE"
    assert r.participation_multiplier == 1


def test_recent_failures_keep_restrict():
    xs = [obs(i, i/20, "MARKET_IMPACT", True) for i in range(8)]
    r = assess_policy_learning_decay(xs, prior_state="RESTRICT", now=NOW)
    assert r.state == "RESTRICT"
    assert r.participation_multiplier == 0.5


def test_thin_history_is_insufficient():
    r = assess_policy_learning_decay([obs(i, i) for i in range(4)], prior_state="ADAPT", now=NOW)
    assert r.state == "INSUFFICIENT"


def test_duplicate_provenance_contaminates():
    xs = [obs(i, i) for i in range(8)]
    xs[1] = PolicyLearningObservation("g1", xs[1].observed_at, "ROUTING_BENEFIT", False, xs[0].provenance_hash)
    r = assess_policy_learning_decay(xs, prior_state="ADAPT", now=NOW)
    assert r.state == "CONTAMINATED"


def test_future_observation_contaminates():
    xs = [obs(i, i) for i in range(7)] + [PolicyLearningObservation("future", NOW + timedelta(minutes=1), "ROUTING_BENEFIT", False, "pf")]
    r = assess_policy_learning_decay(xs, prior_state="STABLE", now=NOW)
    assert r.state == "CONTAMINATED"
