from decimal import Decimal

from veto_intelligence.event_execution_calibration import EventExecutionCalibration
from veto_intelligence.event_venue_router import EventVenueCandidate, route_event_venue


def candidate(exchange: str, *, edge="40", spread="4", depth="0.9", fill="0.9", calibration=None):
    return EventVenueCandidate(
        exchange=exchange,
        event_type="FOMC",
        symbol="BTCUSDT",
        liquidity_bucket="DEEP",
        expected_gross_edge_bps=Decimal(edge),
        normal_round_trip_cost_bps=Decimal("3"),
        observed_spread_bps=Decimal(spread),
        normal_spread_bps=Decimal("2"),
        observed_depth_ratio=Decimal(depth),
        expected_fill_probability=Decimal(fill),
        expected_partial_fill_fraction=Decimal("0.95"),
        stop_distance_bps=Decimal("25"),
        observed_gap_bps=Decimal("5"),
        calibration=calibration,
    )


def test_routes_to_venue_with_better_stressed_execution():
    route = route_event_venue([
        candidate("BINANCE", spread="8", depth="0.55", fill="0.75"),
        candidate("OKX", spread="3", depth="0.95", fill="0.92"),
    ])
    assert route.exchange == "OKX"
    assert route.action in {"ROUTE", "REDUCE"}


def test_exact_venue_tightening_can_remove_nominally_cheaper_venue():
    tighten = EventExecutionCalibration(
        event_type="FOMC",
        decision="TIGHTEN",
        sample_n=40,
        cost_multiplier_adjustment=Decimal("1.8"),
        fill_haircut_adjustment=Decimal("0.65"),
        gap_buffer_bps=Decimal("8"),
        cost_underprediction_rate=Decimal("0.7"),
        fill_overprediction_rate=Decimal("0.7"),
        reason="venue-specific underestimation",
    )
    route = route_event_venue([
        candidate("BINANCE", spread="2.5", depth="0.9", fill="0.9", calibration=tighten),
        candidate("OKX", spread="4", depth="0.9", fill="0.9"),
    ])
    assert route.exchange == "OKX"


def test_no_forced_route_when_all_venues_fail_shock_execution():
    route = route_event_venue([
        candidate("BINANCE", edge="8", spread="12", depth="0.2", fill="0.5"),
        candidate("OKX", edge="8", spread="10", depth="0.25", fill="0.5"),
    ])
    assert route.exchange is None
    assert route.action == "NO_TRADE"
