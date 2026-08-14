from decimal import Decimal

from veto_intelligence.venue_router import VenueCandidate, route_venue


def candidate(exchange, cost, margin='0.2', lev='1.5', health='0.95', depth='0.9', liq='0.2'):
    return VenueCandidate(
        exchange=exchange,
        fee_bps=Decimal(str(cost)), funding_bps=Decimal('0'), spread_bps=Decimal('0.5'), expected_slippage_bps=Decimal('0.5'),
        depth_score=Decimal(depth), health_score=Decimal(health), margin_utilization=Decimal(margin), effective_leverage=Decimal(lev), liquidation_pressure=Decimal(liq),
    )


def test_router_prefers_better_net_execution_quality():
    r=route_venue([candidate('binance','1.0'), candidate('bybit','3.0')])
    assert r.action == 'ROUTE'
    assert r.exchange == 'binance'


def test_router_rejects_overloaded_venue_even_if_cheap():
    r=route_venue([candidate('binance','0.1',margin='0.9'), candidate('okx','1.0')])
    assert r.exchange == 'okx'


def test_router_returns_no_trade_when_all_venues_fail():
    r=route_venue([candidate('binance','0.1',health='0.2')])
    assert r.action == 'NO_TRADE'
    assert r.exchange is None
