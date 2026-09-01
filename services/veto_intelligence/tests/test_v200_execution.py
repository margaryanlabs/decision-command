from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.decision_object import DecisionState, Direction, TradeProposal
from veto_intelligence.execution_engine import ExecutionSide, VenueBook, analyze_execution
from veto_intelligence.pretrade_engine import PreTradeEvidence, analyze_pretrade
from veto_intelligence.regime import RegimeSnapshot
from test_pretrade_engine import context

NOW = datetime(2026, 9, 1, 12, tzinfo=timezone.utc)
INSTRUMENT = "BTC-USDT:perpetual"


def book(**changes):
    values = dict(venue="OKX", observed_at=NOW, bids=((99.99, 100.0),),
                  asks=((100.0, 100.0),), fee_bps=1.0, quality=95.0, instrument_id=INSTRUMENT)
    return VenueBook(**(values | changes))


def assess(books=None, **changes):
    return analyze_execution([book()] if books is None else books,
        **(dict(side=ExecutionSide.BUY, notional_usd=1_000, now=NOW, instrument_id=INSTRUMENT) | changes))


def pretrade(execution):
    return analyze_pretrade(
        proposal=TradeProposal(INSTRUMENT, Direction.LONG, 100, 95, 110, 1_000, 10_000, "1h"),
        admission_context=context(), regime=RegimeSnapshot("TREND", {"TREND": 80}, {}, 90, NOW),
        evidence=PreTradeEvidence({}, {}, {}, {}, 200, 100, 90), execution=execution, now=NOW)


def test_duplicate_snapshot_does_not_double_visible_liquidity():
    shallow = book(asks=((100, 6),))
    result = assess([shallow, shallow])
    assert result.filled_notional_usd == 600
    assert result.state == "INSUFFICIENT_LIQUIDITY"


def test_latest_unavailable_snapshot_cannot_resurrect_older_book():
    result = assess([book(observed_at=NOW - timedelta(seconds=1)), book(available=False)])
    assert result.state == "UNAVAILABLE"
    assert result.filled_notional_usd == 0


def test_conflicting_snapshot_same_venue_time_is_quarantined():
    assert assess([book(), book(asks=((100.01, 100),))]).state == "UNAVAILABLE"


@pytest.mark.parametrize("changes", [
    {"fee_bps": float("nan")}, {"quality": float("inf")}, {"quality": 49},
    {"asks": ((100, float("inf")),)}, {"asks": ((100, 10), (100, 20))},
    {"bids": ((101, 5),)}, {"observed_at": NOW + timedelta(seconds=1)},
    {"instrument_id": "ETH-USDT:perpetual"},
])
def test_invalid_books_never_grant_execution(changes):
    assert assess([book(**changes)]).state == "UNAVAILABLE"


def test_best_quote_is_independent_of_input_level_order_and_string_side():
    result = assess([book(asks=((101, 100), (100, 100)))], side="BUY")
    assert result.reference_price == 100
    assert result.average_price == 100
    assert result.total_execution_cost_bps == 1
    assert result.side == ExecutionSide.BUY


def test_filling_995_percent_is_not_executable():
    result = assess([book(asks=((100, 9.95),))])
    assert result.fill_ratio == .995
    assert result.state == "INSUFFICIENT_LIQUIDITY"


def test_execution_veto_preserves_qualifying_market_thesis():
    result = pretrade(assess([book(asks=((100, 1),))]))
    assert result.decision == DecisionState.VETO
    assert result.execution_analysis["market_decision"] == "ENTER_LONG"
    assert result.execution_analysis["gate"] == "VETO"
    assert any(c.condition_id == "execution-recovered" for c in result.reconsideration_conditions)


@pytest.mark.parametrize("changes,reason", [
    ({"instrument_id": "ETH-USDT:perpetual"}, "EXECUTION_IDENTITY_MISMATCH"),
    ({"side": ExecutionSide.SELL}, "EXECUTION_IDENTITY_MISMATCH"),
    ({"requested_notional_usd": 2_000}, "EXECUTION_SIZE_MISMATCH"),
    ({"observed_at": NOW - timedelta(seconds=6)}, "EXECUTION_STALE"),
    ({"total_execution_cost_bps": -1}, "EXECUTION_UNAVAILABLE"),
    ({"fill_ratio": 2}, "EXECUTION_INSUFFICIENT_LIQUIDITY"),
    ({"filled_notional_usd": 500}, "EXECUTION_INVALID_FILL"),
    ({"total_execution_cost_bps": 30}, "EXECUTION_HIGH_IMPACT"),
])
def test_bound_execution_gate_rejects_inconsistent_assessments(changes, reason):
    result = pretrade(replace(assess(), **changes))
    assert result.decision == DecisionState.VETO
    assert result.execution_analysis["gate_reason"] == reason


def test_execution_cost_caution_never_grants_enter():
    result = pretrade(replace(assess(), total_execution_cost_bps=11))
    assert result.decision == DecisionState.WAIT
    assert result.execution_analysis["gate"] == "WAIT"


def test_good_bound_execution_passes_without_changing_judge():
    result = pretrade(assess())
    assert result.decision == DecisionState.ENTER
    assert result.execution_analysis["gate"] == "PASS"


@pytest.mark.parametrize("notional", [0, -1, float("nan"), float("inf"), True])
def test_invalid_requested_notional_is_rejected(notional):
    with pytest.raises(ValueError):
        assess(notional_usd=notional)
