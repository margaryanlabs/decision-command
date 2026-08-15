from decimal import Decimal

from veto_intelligence.event_execution_model import EventExecutionInputs, assess_event_execution


def base(event="FOMC", **kw):
    data = dict(
        event_type=event,
        expected_gross_edge_bps=Decimal("30"),
        normal_round_trip_cost_bps=Decimal("2"),
        observed_spread_bps=Decimal("2"),
        normal_spread_bps=Decimal("1"),
        observed_depth_ratio=Decimal("0.9"),
        expected_fill_probability=Decimal("0.95"),
        expected_partial_fill_fraction=Decimal("0.95"),
        stop_distance_bps=Decimal("20"),
        observed_gap_bps=Decimal("0"),
    )
    data.update(kw)
    return EventExecutionInputs(**data)


def test_venue_outage_is_never_tradable():
    result = assess_event_execution(base(event="VENUE_OUTAGE"))
    assert result.action == "NO_TRADE"


def test_fomc_edge_must_survive_stressed_costs():
    result = assess_event_execution(base(expected_gross_edge_bps=Decimal("8")))
    assert result.action == "NO_TRADE"
    assert result.stressed_net_edge_bps <= 0


def test_good_event_edge_can_pass_shadow_gate():
    result = assess_event_execution(base(expected_gross_edge_bps=Decimal("60"), observed_spread_bps=Decimal("1.2"), observed_depth_ratio=Decimal("1")))
    assert result.action == "ALLOW"
    assert result.stressed_net_edge_bps > 0


def test_liquidation_cascade_with_depleted_depth_is_blocked():
    result = assess_event_execution(base(event="LIQUIDATION_CASCADE", observed_depth_ratio=Decimal("0.25")))
    assert result.action == "NO_TRADE"


def test_gap_through_stop_reduces_or_blocks():
    result = assess_event_execution(base(observed_gap_bps=Decimal("30"), stop_distance_bps=Decimal("20")))
    assert result.action == "REDUCE"
    assert result.gap_through_stop_bps == Decimal("10")


def test_large_gap_relative_to_stop_blocks():
    result = assess_event_execution(base(observed_gap_bps=Decimal("45"), stop_distance_bps=Decimal("20")))
    assert result.action == "NO_TRADE"
