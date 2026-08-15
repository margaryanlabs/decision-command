from decimal import Decimal

from veto_intelligence.cross_venue_shock_fragmentation import (
    ShockFragmentationAssessment,
    VenueFragmentationAssessment,
)
from veto_intelligence.event_fragmentation_router import route_event_with_fragmentation
from veto_intelligence.event_venue_router import EventVenueCandidate
from veto_intelligence.price_discovery_graph import PriceDiscoveryGraph
from veto_intelligence.price_discovery_graph_shift import PriceDiscoveryGraphShift


def candidate(exchange):
    return EventVenueCandidate(
        exchange=exchange,
        event_type="FOMC",
        symbol="BTCUSDT",
        liquidity_bucket="DEEP",
        expected_gross_edge_bps=Decimal("80"),
        normal_round_trip_cost_bps=Decimal("2"),
        observed_spread_bps=Decimal("3"),
        normal_spread_bps=Decimal("2"),
        observed_depth_ratio=Decimal("0.95"),
        expected_fill_probability=Decimal("0.95"),
        expected_partial_fill_fraction=Decimal("0.95"),
        stop_distance_bps=Decimal("25"),
        observed_gap_bps=Decimal("5"),
    )


def frag(state, venue_states):
    return ShockFragmentationAssessment(
        state=state,
        consensus_price=Decimal("100"),
        max_pairwise_divergence_bps=Decimal("10"),
        venues=tuple(VenueFragmentationAssessment(v, s, Decimal("1"), Decimal("1"), 100, "x") for v, s in venue_states),
        reason="x",
    )


def graph(state, leader=None):
    return PriceDiscoveryGraph(
        "FOMC",
        state,
        leader,
        Decimal("0.5"),
        Decimal("0.2"),
        (),
        (),
        "test graph",
    )


def shift(state, multiplier="1"):
    return PriceDiscoveryGraphShift(
        state,
        "BINANCE",
        "BINANCE" if state != "SHIFTED" else "DERIBIT",
        Decimal("0.8"),
        Decimal("0.7"),
        Decimal(multiplier),
        "test shift",
    )


def test_fragmented_market_blocks_event_route():
    r = route_event_with_fragmentation([candidate("BINANCE"), candidate("OKX")], frag("FRAGMENTED", [("BINANCE", "ELIGIBLE"), ("OKX", "ELIGIBLE")]))
    assert r.action == "NO_TRADE"


def test_watch_excludes_bad_venue_and_caps_shadow_size():
    r = route_event_with_fragmentation(
        [candidate("BINANCE"), candidate("OKX"), candidate("BYBIT")],
        frag("WATCH", [("BINANCE", "ELIGIBLE"), ("OKX", "ELIGIBLE"), ("BYBIT", "EXCLUDE")]),
    )
    assert r.exchange in {"BINANCE", "OKX"}
    assert r.action == "REDUCE"
    assert r.size_multiplier <= Decimal("0.50")


def test_single_surviving_venue_is_not_forced():
    r = route_event_with_fragmentation(
        [candidate("BINANCE"), candidate("OKX")],
        frag("WATCH", [("BINANCE", "ELIGIBLE"), ("OKX", "EXCLUDE")]),
    )
    assert r.action == "NO_TRADE"


def test_fragmented_price_discovery_graph_blocks_route_even_if_venues_align():
    r = route_event_with_fragmentation(
        [candidate("BINANCE"), candidate("OKX")],
        frag("CLEAR", [("BINANCE", "ELIGIBLE"), ("OKX", "ELIGIBLE")]),
        price_discovery_graph=graph("FRAGMENTED", "BINANCE"),
    )
    assert r.action == "NO_TRADE"
    assert r.exchange is None


def test_ambiguous_price_discovery_caps_shadow_risk_without_forcing_leader_execution():
    r = route_event_with_fragmentation(
        [candidate("BINANCE"), candidate("OKX")],
        frag("CLEAR", [("BINANCE", "ELIGIBLE"), ("OKX", "ELIGIBLE")]),
        price_discovery_graph=graph("WATCH"),
    )
    assert r.action == "REDUCE"
    assert r.size_multiplier <= Decimal("0.35")


def test_clear_graph_does_not_force_execution_onto_discovery_leader():
    r = route_event_with_fragmentation(
        [candidate("BINANCE"), candidate("OKX")],
        frag("CLEAR", [("BINANCE", "ELIGIBLE"), ("OKX", "ELIGIBLE")]),
        price_discovery_graph=graph("CLEAR", "DERIBIT"),
    )
    assert r.exchange in {"BINANCE", "OKX"}
    assert r.action != "NO_TRADE"


def test_confirmed_graph_shift_blocks_new_event_route():
    r = route_event_with_fragmentation(
        [candidate("BINANCE"), candidate("OKX")],
        frag("CLEAR", [("BINANCE", "ELIGIBLE"), ("OKX", "ELIGIBLE")]),
        price_discovery_graph=graph("CLEAR", "DERIBIT"),
        graph_shift=shift("SHIFTED", "0"),
    )
    assert r.action == "NO_TRADE"
    assert r.exchange is None


def test_decaying_graph_reduces_size_by_transition_trust():
    r = route_event_with_fragmentation(
        [candidate("BINANCE"), candidate("OKX")],
        frag("CLEAR", [("BINANCE", "ELIGIBLE"), ("OKX", "ELIGIBLE")]),
        price_discovery_graph=graph("CLEAR", "BINANCE"),
        graph_shift=shift("DECAYING", "0.18"),
    )
    assert r.action == "REDUCE"
    assert r.size_multiplier <= Decimal("0.18")
