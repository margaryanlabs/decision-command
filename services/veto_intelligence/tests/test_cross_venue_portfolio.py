from decimal import Decimal

from veto_intelligence.cross_venue_portfolio import VenueAccountState, VenuePositionState, assess_cross_venue_portfolio


def test_cross_venue_blocks_excessive_effective_leverage():
    result = assess_cross_venue_portfolio(
        accounts=[VenueAccountState('binance', Decimal('10000'), Decimal('8000'), Decimal('10000'))],
        positions=[VenuePositionState('binance','BTCUSDT','LONG',Decimal('50000'),Decimal('100'),Decimal('92'))],
    )
    assert result.action == 'NO_TRADE'
    assert result.effective_leverage == Decimal('5')


def test_cross_venue_reduces_correlated_liquidation_pressure():
    result = assess_cross_venue_portfolio(
        accounts=[VenueAccountState('binance', Decimal('50000'), Decimal('45000'), Decimal('50000'))],
        positions=[
            VenuePositionState('binance','BTCUSDT','LONG',Decimal('30000'),Decimal('100'),Decimal('94')),
            VenuePositionState('bybit','ETHUSDT','LONG',Decimal('25000'),Decimal('100'),Decimal('94')),
        ],
        correlations={('BTCUSDT','ETHUSDT'): Decimal('0.95')},
        max_correlated_liquidation_pressure=Decimal('0.10'),
    )
    assert result.action in {'REDUCE','NO_TRADE'}
