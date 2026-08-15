from decimal import Decimal

from veto_intelligence.event_regime_robustness import EventOutcome, assess_event_regime_robustness


def test_stable_normal_and_shock_edge_passes():
    rows = [EventOutcome("NORMAL", Decimal("2")) for _ in range(100)]
    rows += [EventOutcome("CPI", Decimal("3")) for _ in range(10)]
    rows += [EventOutcome("FOMC", Decimal("1")) for _ in range(10)]
    result = assess_event_regime_robustness(rows)
    assert result.decision == "PASS"


def test_policy_living_only_on_shocks_is_blocked():
    rows = [EventOutcome("NORMAL", Decimal("-0.5")) for _ in range(100)]
    rows += [EventOutcome("LIQUIDATION_CASCADE", Decimal("12")) for _ in range(20)]
    result = assess_event_regime_robustness(rows)
    assert result.decision == "BLOCK"


def test_large_shock_profit_concentration_is_blocked():
    rows = [EventOutcome("NORMAL", Decimal("0.6")) for _ in range(100)]
    rows += [EventOutcome("CPI", Decimal("15")) for _ in range(20)]
    result = assess_event_regime_robustness(rows)
    assert result.decision == "BLOCK"
    assert result.dominant_event_type == "CPI"


def test_insufficient_shock_evidence_stays_watch():
    rows = [EventOutcome("NORMAL", Decimal("2")) for _ in range(115)]
    rows += [EventOutcome("FUNDING_SHOCK", Decimal("2")) for _ in range(5)]
    result = assess_event_regime_robustness(rows)
    assert result.decision == "WATCH"
