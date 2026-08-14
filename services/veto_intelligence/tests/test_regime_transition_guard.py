from decimal import Decimal

from veto_intelligence.regime_transition_guard import evaluate_regime_transition


def test_ambiguous_regime_fails_closed():
    d = evaluate_regime_transition(probabilities={"TREND":0.40,"RANGE":0.35,"STRESS":0.25}, previous_primary="TREND")
    assert d.action == "NO_TRADE"
    assert d.risk_multiplier == Decimal("0")


def test_clear_new_regime_requires_half_risk_rebuild():
    d = evaluate_regime_transition(probabilities={"TREND":0.80,"RANGE":0.15,"STRESS":0.05}, previous_primary="RANGE")
    assert d.action == "REDUCE"
    assert d.risk_multiplier == Decimal("0.50")
    assert d.changed is True


def test_stable_high_confidence_regime_allows_normal_evidence():
    d = evaluate_regime_transition(probabilities={"TREND":0.82,"RANGE":0.12,"STRESS":0.06}, previous_primary="TREND")
    assert d.action == "ALLOW"
    assert d.risk_multiplier == Decimal("1")
