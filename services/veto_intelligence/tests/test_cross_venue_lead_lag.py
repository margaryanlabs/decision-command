from decimal import Decimal

from veto_intelligence.cross_venue_lead_lag import VenueReturnSeries, assess_cross_venue_lead_lag


def test_detects_price_discovery_leader():
    leader = tuple(Decimal(str(x)) for x in [1, 2, -1, 3, -2, 1, 4, -3] * 5)
    # peer approximately follows leader one step later
    peer = (Decimal("0"),) + leader[:-1]
    results = {r.exchange: r for r in assess_cross_venue_lead_lag([
        VenueReturnSeries("BINANCE", leader, 50),
        VenueReturnSeries("OKX", peer, 50),
    ], min_lead_score=Decimal("0.25"), min_confidence=Decimal("0.35"))}
    assert results["BINANCE"].state == "LEADER"
    assert results["OKX"].state in {"LAGGER", "ALIGNED"}


def test_stale_book_cannot_be_classified_as_leader():
    x = tuple(Decimal(str(v)) for v in [1, -1, 2, -2, 3, -3] * 5)
    results = {r.exchange: r for r in assess_cross_venue_lead_lag([
        VenueReturnSeries("BINANCE", x, 5000),
        VenueReturnSeries("OKX", x, 10),
    ])}
    assert results["BINANCE"].state == "STALE"
