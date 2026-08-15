from decimal import Decimal

from veto_intelligence.edge_decay_detector import EdgeObservation, assess_edge_decay
from veto_intelligence.edge_decay_quarantine import gate_policy_on_edge_decay


def obs(ret, win, conf="0.60"):
    return EdgeObservation(Decimal(str(ret)), win, Decimal(conf))


def stable_series():
    baseline = [obs("4", True) if i % 5 else obs("-2", False) for i in range(220)]
    recent = [obs("3", True) if i % 5 else obs("-2", False) for i in range(50)]
    return baseline + recent


def test_stable_edge_survives():
    a = assess_edge_decay(stable_series())
    assert a.state == "STABLE"


def test_negative_recent_edge_is_decayed():
    series = stable_series()[:-50] + [obs("-3", False, "0.80") for _ in range(50)]
    a = assess_edge_decay(series)
    assert a.state == "DECAYED"
    gate = gate_policy_on_edge_decay(a)
    assert gate.decision == "QUARANTINE"
    assert gate.allocation_cap == Decimal("0")


def test_watch_caps_shadow_allocation():
    baseline = [obs("4", True) if i % 5 else obs("-2", False) for i in range(220)]
    recent = [obs("1", True) if i % 3 else obs("-2", False) for i in range(50)]
    a = assess_edge_decay(baseline + recent)
    assert a.state in {"WATCH", "DECAYED"}
    gate = gate_policy_on_edge_decay(a)
    assert gate.allocation_cap <= Decimal("0.10")


def test_stable_policy_needs_fresh_recovery_sample():
    a = assess_edge_decay(stable_series())
    gate = gate_policy_on_edge_decay(a, fresh_shadow_samples=20, recovery_samples_required=100)
    assert gate.decision == "REDUCE"
    assert gate.allocation_cap == Decimal("0.25")
