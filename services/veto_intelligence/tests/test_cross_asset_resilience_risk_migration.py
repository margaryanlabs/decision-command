from decimal import Decimal

from veto_intelligence.cross_asset_resilience_risk_migration import StressLossPoint, assess_risk_migration


def p(sid, loss):
    return StressLossPoint(sid, Decimal(loss))


def test_improved_when_total_falls_without_more_concentration():
    before = [p("a", "0.5"), p("b", "0.4"), p("c", "0.3")]
    after = [p("a", "0.2"), p("b", "0.2"), p("c", "0.15")]
    result = assess_risk_migration(before, after)
    assert result.state in {"IMPROVED", "STABLE"}
    assert result.state != "MIGRATED"


def test_migrated_when_one_scenario_dominates():
    before = [p("a", "0.4"), p("b", "0.4"), p("c", "0.4")]
    after = [p("a", "0.05"), p("b", "0.05"), p("c", "0.5")]
    result = assess_risk_migration(before, after)
    assert result.state == "MIGRATED"
    assert result.after_dominant_scenario == "c"


def test_missing_scenario_is_insufficient():
    assert assess_risk_migration([p("a", "0.4")], [p("b", "0.2")]).state == "INSUFFICIENT"


def test_duplicate_scenario_is_insufficient():
    before = [p("a", "0.3"), p("a", "0.2")]
    after = [p("a", "0.1")]
    assert assess_risk_migration(before, after).state == "INSUFFICIENT"
