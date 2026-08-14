from decimal import Decimal

from veto_intelligence.live_promotion import ShadowWindow, evaluate_shadow_promotion, evaluate_tiny_live_promotion


def good_window():
    return ShadowWindow(80,Decimal('100'),Decimal('3.0'),Decimal('1.25'),Decimal('2.0'),Decimal('5'),0,0,0)


def test_shadow_requires_multiple_clean_windows():
    verdict=evaluate_shadow_promotion([good_window(),good_window(),good_window()])
    assert verdict.eligible
    assert verdict.stage == 'TINY_LIVE'
    assert verdict.max_live_risk_pct == Decimal('0.10')
    assert verdict.max_live_leverage == 3


def test_shadow_blocks_unprotected_position():
    bad=ShadowWindow(80,Decimal('100'),Decimal('3.0'),Decimal('1.25'),Decimal('2.0'),Decimal('5'),0,1,0)
    verdict=evaluate_shadow_promotion([good_window(),good_window(),bad])
    assert not verdict.eligible
    assert any('unprotected-position' in reason for reason in verdict.reasons)


def test_tiny_live_blocks_incidents():
    verdict=evaluate_tiny_live_promotion(trades=120,net_pnl_usd=Decimal('500'),max_drawdown_pct=Decimal('1.5'),incidents=1)
    assert not verdict.eligible
