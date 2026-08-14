from __future__ import annotations

import asyncio
from decimal import Decimal

from veto_intelligence.exchange_protection import verify_full_stop_coverage


def test_stop_coverage_must_cover_full_position():
    async def run():
        await verify_full_stop_coverage(exchange="bybit",position_qty=Decimal("1"),protected_qty=Decimal("1"),stop_active=True)
        try:
            await verify_full_stop_coverage(exchange="bybit",position_qty=Decimal("1"),protected_qty=Decimal("0.7"),stop_active=True)
        except PermissionError:
            pass
        else:
            raise AssertionError("partial stop coverage must fail")
    asyncio.run(run())


def test_missing_stop_fails_closed():
    async def run():
        try:
            await verify_full_stop_coverage(exchange="binance",position_qty=Decimal("0.5"),protected_qty=Decimal("0"),stop_active=False)
        except PermissionError:
            return
        raise AssertionError("missing stop must fail closed")
    asyncio.run(run())
