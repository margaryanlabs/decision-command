from decimal import Decimal

from veto_intelligence.adaptive_admission import evaluate_adaptive_admission
from veto_intelligence.adaptive_strategy_selector import StrategyChoice, shrink_edge, wilson_lower_bound


def test_wilson_lower_bound_penalizes_small_sample():
    small = wilson_lower_bound(6, 10)
    large = wilson_lower_bound(600, 1000)
    assert small < large
    assert small < Decimal("0.50")


def test_shrink_edge_pulls_small_sample_toward_zero():
    raw = Decimal("10")
    assert shrink_edge(raw, 25, prior_strength=100) < shrink_edge(raw, 500, prior_strength=100)
    assert shrink_edge(raw, 25, prior_strength=100) < raw


def test_no_trade_choice_blocks_admission():
    choice = StrategyChoice("NO_TRADE", "insufficient evidence", 0, None, None, Decimal("0"))
    admission = evaluate_adaptive_admission(requested_mode="SCALP", choice=choice)
    assert admission.action == "NO_TRADE"


def test_different_proven_mode_requires_rebuild_not_silent_switch():
    choice = StrategyChoice("INTRADAY", "evidence prefers intraday", 500, Decimal("0.58"), Decimal("6"), Decimal("0.70"))
    admission = evaluate_adaptive_admission(requested_mode="SCALP", choice=choice)
    assert admission.action == "MODIFY"
    assert admission.recommended_mode == "INTRADAY"


def test_matching_proven_mode_allows_horizon_only():
    choice = StrategyChoice("SCALP", "evidence prefers scalp", 500, Decimal("0.58"), Decimal("6"), Decimal("0.70"))
    admission = evaluate_adaptive_admission(requested_mode="SCALP", choice=choice)
    assert admission.action == "ALLOW"
