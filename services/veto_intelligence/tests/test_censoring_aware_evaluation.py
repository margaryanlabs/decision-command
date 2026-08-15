from decimal import Decimal

from veto_intelligence.censoring_aware_evaluation import CensoredOutcome, evaluate_censored_edge


def test_positive_edge_survives_small_censoring():
    rows = [CensoredOutcome("COMPLETE", Decimal("2"), Decimal("-5")) for _ in range(95)]
    rows += [CensoredOutcome("UNRESOLVED", None, Decimal("-5")) for _ in range(5)]
    result = evaluate_censored_edge(rows)
    assert result.decision == "PASS"
    assert result.pessimistic_mean_bps > 0


def test_edge_disappears_under_pessimistic_bounds():
    rows = [CensoredOutcome("COMPLETE", Decimal("1"), Decimal("-8")) for _ in range(85)]
    rows += [CensoredOutcome("UNRESOLVED", None, Decimal("-8")) for _ in range(15)]
    result = evaluate_censored_edge(rows)
    assert result.decision == "BLOCK"


def test_high_unresolved_rate_blocks_even_if_observed_edge_good():
    rows = [CensoredOutcome("COMPLETE", Decimal("8"), Decimal("-4")) for _ in range(75)]
    rows += [CensoredOutcome("UNRESOLVED", None, Decimal("-4")) for _ in range(25)]
    result = evaluate_censored_edge(rows)
    assert result.decision == "BLOCK"


def test_small_sample_is_watch():
    rows = [CensoredOutcome("COMPLETE", Decimal("3"), Decimal("-5")) for _ in range(20)]
    result = evaluate_censored_edge(rows)
    assert result.decision == "WATCH"
