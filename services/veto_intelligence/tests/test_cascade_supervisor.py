from decimal import Decimal

from veto_intelligence.cascade_supervisor import evaluate_cascade
from veto_intelligence.cross_venue_portfolio import CrossVenuePortfolioAssessment, VenuePositionState


def portfolio(pressure='0.2', margin='0.3'):
    return CrossVenuePortfolioAssessment(
        total_equity_usd=Decimal('50000'), total_available_usd=Decimal('40000'), gross_exposure_usd=Decimal('50000'),
        net_exposure_usd=Decimal('50000'), effective_leverage=Decimal('1'), margin_utilization=Decimal(margin),
        min_liquidation_distance_fraction=Decimal('0.1'), correlated_liquidation_pressure=Decimal(pressure),
        action='ALLOW', size_multiplier=Decimal('1'), reasons=(),
    )


def test_cascade_halts_when_multiple_positions_near_liquidation():
    positions=[
        VenuePositionState('binance','BTCUSDT','LONG',Decimal('20000'),Decimal('100'),Decimal('94')),
        VenuePositionState('bybit','ETHUSDT','LONG',Decimal('20000'),Decimal('100'),Decimal('94')),
    ]
    assert evaluate_cascade(portfolio=portfolio(),positions=positions).action == 'HALT_NEW_RISK'


def test_cascade_flattens_when_pressure_is_critical():
    assert evaluate_cascade(portfolio=portfolio(pressure='2.0'),positions=[]).action == 'FLATTEN'
