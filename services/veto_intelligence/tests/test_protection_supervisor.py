import asyncio
from decimal import Decimal

from veto_intelligence.protection_supervisor import ProtectionSupervisor
from veto_intelligence.protective_orders import build_protective_plan


def test_live_unprotected_position_requests_flatten():
    calls=[]
    async def flatten(symbol,qty): calls.append((symbol,qty))
    plan=build_protective_plan(entry_side='BUY',quantity=Decimal('1'),entry_price=Decimal('100'),stop_price=Decimal('98'),take_profit_price=Decimal('104'))
    snap=asyncio.run(ProtectionSupervisor(flatten=flatten).verify_or_flatten(symbol='BTCUSDT',position_qty=Decimal('1'),confirmed_stop_qty=Decimal('0'),confirmed_stop_price=None,plan=plan,environment='LIVE'))
    assert snap.state == 'FLATTENING'
    assert calls == [('BTCUSDT',Decimal('1'))]


def test_confirmed_stop_keeps_position_protected():
    async def flatten(symbol,qty): raise AssertionError('must not flatten')
    plan=build_protective_plan(entry_side='BUY',quantity=Decimal('1'),entry_price=Decimal('100'),stop_price=Decimal('98'),take_profit_price=Decimal('104'))
    snap=asyncio.run(ProtectionSupervisor(flatten=flatten).verify_or_flatten(symbol='BTCUSDT',position_qty=Decimal('1'),confirmed_stop_qty=Decimal('1'),confirmed_stop_price=Decimal('98'),plan=plan,environment='LIVE'))
    assert snap.state == 'PROTECTED'
