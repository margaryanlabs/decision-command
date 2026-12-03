from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.counterfactual_simulation import SimulationCosts, simulate_counterfactual
from veto_intelligence.decision_object import DecisionState, Direction, TradeProposal
from veto_intelligence.outcome_core import CounterfactualClass, PricePoint, classify_counterfactual, measure_horizon

NOW = datetime(2026, 9, 1, 12, tzinfo=timezone.utc)
TRADE = TradeProposal("BTC-USDT:perpetual", Direction.LONG, 100, 95, 110, 1_000, 10_000, "5m")
COSTS = SimulationCosts(2, 2, 1, 1, 0, "test-explicit-assumptions")


def points(*prices):
    return [PricePoint(NOW + timedelta(minutes=i), p) for i, p in enumerate(prices)]


def measure(path, proposal=TRADE):
    return measure_horizon(
        proposal, path, decision_at=NOW, horizon="5m",
        duration=timedelta(minutes=5), maximum_gap=timedelta(minutes=1),
    )


def simulate(path, **changes):
    return simulate_counterfactual(**(dict(decision_id="decision-1", decision=DecisionState.VETO,
        proposal=TRADE, decision_at=NOW, duration=timedelta(minutes=5), horizon="5m",
        points=path, costs=COSTS) | changes))


def test_post_horizon_price_cannot_create_a_stop_hit_or_change_return():
    outcome = measure([
        PricePoint(NOW + timedelta(minutes=4, seconds=59), 102),
        PricePoint(NOW + timedelta(minutes=5, seconds=1), 90),
    ])
    assert outcome is not None
    assert outcome.future_price == 102
    assert outcome.signed_return_bps == 200
    assert outcome.stop_hit is None
    assert outcome.maximum_adverse_excursion_bps == 0


def test_conflicting_prices_at_same_instant_are_indeterminate():
    assert measure(points(100, 99, 98, 97, 96, 96) + [PricePoint(NOW + timedelta(minutes=5), 110)]) is None


@pytest.mark.parametrize("price", [float("nan"), float("inf"), 0, -1])
def test_invalid_path_price_is_not_a_profitable_outcome(price):
    assert measure(points(100, 99, price, 99, 99, 99)) is None


def test_barrier_tie_or_missing_order_cannot_claim_a_successful_veto():
    measured = measure(points(100, 94, 111, 101, 101, 101))
    assert measured is not None
    for value in [60.0, None, float("nan")]:
        ambiguous = replace(measured, time_to_target_seconds=value, time_to_stop_seconds=60)
        assert classify_counterfactual(DecisionState.VETO, ambiguous) == CounterfactualClass.INDETERMINATE


def test_string_long_direction_matches_enum():
    assert measure(points(100, 101, 102, 103, 104, 105), replace(TRADE, direction="LONG")).signed_return_bps == 500


def test_simulation_uses_first_barrier_and_explicit_costs():
    result = simulate(points(100, 94, 111, 102, 103, 104))
    assert result.state == "HYPOTHETICAL"
    assert result.exit_reason == "STOP"
    assert result.gross_return_bps == -500
    assert result.net_return_bps == -506
    assert result.hypothetical_pnl_usd == -50.6
    assert result.estimated_avoided_loss_usd == 50.6
    assert result.classification == CounterfactualClass.TRUE_VETO


def test_profitable_blocked_opportunity_is_reported_as_false_veto():
    result = simulate(points(100, 111, 94, 100, 100, 100))
    assert result.classification == CounterfactualClass.FALSE_VETO
    assert result.missed_opportunity_usd == 99.4
    assert result.estimated_avoided_loss_usd == 0
    assert result.exit_reason == "TARGET"


def test_fees_can_turn_small_gross_gain_into_net_loss():
    result = simulate(points(100, 100, 100, 100, 100, 100.01))
    assert result.gross_return_bps == 1
    assert result.net_return_bps == -5
    assert result.classification == CounterfactualClass.TRUE_VETO


def test_sparse_observations_do_not_claim_barrier_order_or_saved_money():
    result = simulate([PricePoint(NOW, 100), PricePoint(NOW + timedelta(minutes=5), 90)])
    assert result.state == "INCOMPLETE_PATH"
    assert result.estimated_avoided_loss_usd is None
    assert result.hypothetical_pnl_usd is None


def test_costed_simulation_abstains_for_two_touches_in_one_bar():
    path = [PricePoint(NOW + timedelta(minutes=5), 102, NOW, 94, 111)]
    result = simulate(path)
    assert result.state == "AMBIGUOUS_BARRIER_ORDER"
    assert result.estimated_avoided_loss_usd is None
    assert result.hypothetical_pnl_usd is None


def test_partial_actions_remain_outside_binary_counterfactual():
    result = simulate(points(100, 100, 100, 100, 100, 101), decision=DecisionState.REDUCE)
    assert result.state == "UNSUPPORTED_ACTION"
    assert result.classification == CounterfactualClass.INDETERMINATE
