from decimal import Decimal

from veto_intelligence.walk_forward_validation import TradeOutcome, controlled_exploration_rate, evaluate_walk_forward


def _rows(n: int, value: str, wins: int | None = None):
    wins = n if wins is None else wins
    return [TradeOutcome(Decimal(value), i < wins) for i in range(n)]


def test_walk_forward_requires_independent_sample():
    result = evaluate_walk_forward(_rows(399, "2"), train_size=300, eval_size=100)
    assert result.role == "INSUFFICIENT"


def test_positive_train_but_bad_eval_is_rejected():
    rows = _rows(300, "4", 180) + _rows(100, "-2", 40)
    result = evaluate_walk_forward(rows, train_size=300, eval_size=100)
    assert result.role == "REJECTED"


def test_stable_oos_can_be_champion():
    rows = _rows(300, "4", 180) + _rows(100, "3", 60)
    result = evaluate_walk_forward(rows, train_size=300, eval_size=100)
    assert result.role == "CHAMPION"
    assert result.evaluation.mean_bps == Decimal("3")


def test_exploration_is_zero_for_live_capital():
    assert controlled_exploration_rate(role="CHALLENGER", environment="LIVE") == Decimal("0")
    assert controlled_exploration_rate(role="CHALLENGER", environment="SHADOW") > 0
