from decimal import Decimal

from veto_intelligence.champion_challenger import StrategyStatus, evaluate_transition


def test_challenger_promotes_only_with_strong_oos_evidence():
    s = StrategyStatus("CHALLENGER", 120, Decimal("3"), Decimal("0.56"), Decimal("0.82"), Decimal("2"), Decimal("40"))
    d = evaluate_transition(s)
    assert d.action == "PROMOTE"
    assert d.next_role == "CHAMPION"


def test_champion_revokes_fast_on_recent_negative_edge():
    s = StrategyStatus("CHAMPION", 300, Decimal("4"), Decimal("0.58"), Decimal("0.90"), Decimal("-1"), Decimal("50"))
    d = evaluate_transition(s)
    assert d.action == "REVOKE"
    assert d.next_role == "REJECTED"


def test_champion_demotes_when_thresholds_weaken_without_emergency_breach():
    s = StrategyStatus("CHAMPION", 120, Decimal("0.8"), Decimal("0.51"), Decimal("0.60"), Decimal("0.5"), Decimal("50"))
    d = evaluate_transition(s)
    assert d.action == "DEMOTE"
    assert d.next_role == "CHALLENGER"
