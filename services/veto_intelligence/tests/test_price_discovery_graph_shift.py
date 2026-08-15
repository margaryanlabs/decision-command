from decimal import Decimal

from veto_intelligence.price_discovery_graph import PriceDiscoveryEdge, PriceDiscoveryGraph
from veto_intelligence.price_discovery_graph_shift import assess_price_discovery_graph_shift


def edge(a, b, strength="0.5"):
    return PriceDiscoveryEdge(a, b, 1, Decimal("0.8"), Decimal("0.2"), Decimal(strength), Decimal("0.8"))


def graph(leader, score, edges, state="CLEAR"):
    return PriceDiscoveryGraph(
        "FOMC",
        state,
        leader,
        Decimal(score),
        Decimal("0.2"),
        tuple(edges),
        (),
        "test",
    )


def test_stable_graph_retains_trust():
    baseline = graph("BINANCE", "0.8", [edge("BINANCE", "OKX"), edge("BINANCE", "BYBIT")])
    current = graph("BINANCE", "0.7", [edge("BINANCE", "OKX"), edge("BINANCE", "BYBIT")])
    shift = assess_price_discovery_graph_shift(baseline, current)
    assert shift.state == "STABLE"
    assert shift.trust_multiplier > Decimal("0.5")


def test_dominant_leader_change_revokes_prior():
    baseline = graph("BINANCE", "0.8", [edge("BINANCE", "OKX"), edge("BINANCE", "BYBIT")])
    current = graph("DERIBIT", "0.9", [edge("DERIBIT", "BINANCE"), edge("DERIBIT", "OKX")])
    shift = assess_price_discovery_graph_shift(baseline, current)
    assert shift.state == "SHIFTED"
    assert shift.trust_multiplier == Decimal("0")


def test_same_leader_with_collapsed_network_is_shifted():
    baseline = graph("BINANCE", "0.8", [edge("BINANCE", "OKX"), edge("BINANCE", "BYBIT"), edge("BINANCE", "COINBASE")])
    current = graph("BINANCE", "0.8", [edge("OKX", "BYBIT")])
    shift = assess_price_discovery_graph_shift(baseline, current)
    assert shift.state == "SHIFTED"
    assert shift.edge_overlap <= Decimal("0.25")


def test_watch_graph_is_never_treated_as_stable():
    baseline = graph("BINANCE", "0.8", [edge("BINANCE", "OKX"), edge("BINANCE", "BYBIT")])
    current = graph("BINANCE", "0.7", [edge("BINANCE", "OKX"), edge("BINANCE", "BYBIT")], state="WATCH")
    shift = assess_price_discovery_graph_shift(baseline, current)
    assert shift.state == "DECAYING"
    assert shift.trust_multiplier <= Decimal("0.5")
