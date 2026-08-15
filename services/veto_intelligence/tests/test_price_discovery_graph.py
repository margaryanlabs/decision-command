from decimal import Decimal
from random import Random

from veto_intelligence.cross_venue_lead_lag import VenueReturnSeries
from veto_intelligence.price_discovery_graph import build_price_discovery_graph


def shifted(values, lag=1):
    base = tuple(Decimal(str(x)) for x in values)
    return (Decimal("0"),) * lag + base[:-lag]


def directional_series(seed=7, n=64):
    rng = Random(seed)
    return tuple(Decimal(rng.randint(-9, 9)) for _ in range(n))


def test_graph_identifies_broad_price_discovery_leader():
    leader = directional_series(7)
    okx = shifted(leader, 1)
    bybit = shifted(leader, 1)
    graph = build_price_discovery_graph(
        [
            VenueReturnSeries("BINANCE", leader, 10),
            VenueReturnSeries("OKX", okx, 10),
            VenueReturnSeries("BYBIT", bybit, 10),
        ]
    )
    assert graph.state == "CLEAR"
    assert graph.dominant_leader == "BINANCE"
    assert {e.target_exchange for e in graph.edges if e.source_exchange == "BINANCE"} == {"OKX", "BYBIT"}


def test_stale_venue_is_removed_from_graph():
    leader = directional_series(11)
    graph = build_price_discovery_graph(
        [
            VenueReturnSeries("BINANCE", leader, 5000),
            VenueReturnSeries("OKX", shifted(leader, 1), 10),
        ]
    )
    assert graph.state == "INSUFFICIENT"
    assert graph.dominant_leader is None


def test_event_regime_is_preserved_as_graph_identity():
    leader = directional_series(13)
    graph = build_price_discovery_graph(
        [
            VenueReturnSeries("DERIBIT", leader, 10),
            VenueReturnSeries("BINANCE", shifted(leader, 1), 10),
        ],
        event_type="FOMC",
    )
    assert graph.event_type == "FOMC"
    assert graph.state == "CLEAR"
    assert graph.dominant_leader == "DERIBIT"


def test_weak_directional_evidence_never_invents_a_leader():
    aligned = directional_series(17)
    graph = build_price_discovery_graph(
        [
            VenueReturnSeries("BINANCE", aligned, 10),
            VenueReturnSeries("OKX", aligned, 10),
            VenueReturnSeries("BYBIT", aligned, 10),
        ]
    )
    assert graph.state == "WATCH"
    assert graph.dominant_leader is None
