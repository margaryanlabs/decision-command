from decimal import Decimal

from veto_intelligence.context_drift_detector import FeatureBaseline, assess_context_drift
from veto_intelligence.policy_quarantine import evaluate_policy_quarantine


def baseline():
    return {
        "vol": FeatureBaseline(Decimal("10"), Decimal("2"), Decimal("5"), Decimal("15")),
        "spread": FeatureBaseline(Decimal("3"), Decimal("1"), Decimal("1"), Decimal("6")),
        "depth": FeatureBaseline(Decimal("100"), Decimal("20"), Decimal("50"), Decimal("160")),
        "imbalance": FeatureBaseline(Decimal("0"), Decimal("0.2"), Decimal("-0.6"), Decimal("0.6")),
    }


def test_in_distribution_allows_after_recovery_sample():
    drift = assess_context_drift({"vol":Decimal("11"),"spread":Decimal("3"),"depth":Decimal("110"),"imbalance":Decimal("0.1")}, baseline())
    q = evaluate_policy_quarantine(drift, fresh_shadow_observations=150)
    assert drift.state == "IN_DISTRIBUTION"
    assert q.action == "ALLOW"


def test_watch_reduces_shadow_allocation():
    drift = assess_context_drift({"vol":Decimal("16"),"spread":Decimal("5"),"depth":Decimal("90"),"imbalance":Decimal("0.2")}, baseline())
    q = evaluate_policy_quarantine(drift, fresh_shadow_observations=150)
    assert drift.state in {"WATCH", "OOD"}
    if drift.state == "WATCH":
        assert q.action == "REDUCE"


def test_ood_quarantines_policy():
    drift = assess_context_drift({"vol":Decimal("24"),"spread":Decimal("9"),"depth":Decimal("30"),"imbalance":Decimal("0.9")}, baseline())
    q = evaluate_policy_quarantine(drift, fresh_shadow_observations=500)
    assert drift.state == "OOD"
    assert q.action == "QUARANTINE"
    assert q.allocation_cap == Decimal("0")


def test_normalized_context_still_needs_fresh_sample():
    drift = assess_context_drift({"vol":Decimal("10"),"spread":Decimal("3"),"depth":Decimal("100"),"imbalance":Decimal("0")}, baseline())
    q = evaluate_policy_quarantine(drift, fresh_shadow_observations=20)
    assert q.action == "REDUCE"
    assert q.allocation_cap == Decimal("0.25")
