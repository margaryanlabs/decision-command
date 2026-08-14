from __future__ import annotations

import asyncio
from decimal import Decimal

from veto_intelligence.fault_injection import FaultInjectionHarness


def test_ack_timeout_reconciles_existing_order():
    harness = FaultInjectionHarness()
    async def run():
        async def submit_once(): return "veto-123"
        async def reconcile(): return "veto-123"
        result = await harness.ack_timeout(submit_once=submit_once, reconcile=reconcile)
        assert result.safe
        assert not result.duplicate_risk_created
    asyncio.run(run())


def test_duplicate_fill_is_idempotent():
    harness = FaultInjectionHarness(); seen=set()
    async def run():
        async def apply(fill_id: str):
            if fill_id in seen: return False
            seen.add(fill_id); return True
        result=await harness.duplicate_fill(apply_fill=apply,fill_id="fill-1")
        assert result.safe
    asyncio.run(run())


def test_stream_loss_blocks_new_risk():
    harness=FaultInjectionHarness()
    async def run():
        result=await harness.stream_loss(stream_fresh=lambda:False,can_open_risk=lambda:False)
        assert result.safe
    asyncio.run(run())


def test_stop_reject_forces_immediate_flatten():
    harness=FaultInjectionHarness()
    async def run():
        async def reject_stop(): raise RuntimeError("venue rejected protective stop")
        async def flatten(): return True
        result=await harness.stop_reject(position_qty=Decimal("0.1"),place_stop=reject_stop,flatten=flatten,protection_timeout_seconds=1)
        assert result.safe
        assert result.unprotected_position_seconds <= 1
    asyncio.run(run())


def test_restart_requires_full_protection():
    harness=FaultInjectionHarness()
    async def run():
        bad=await harness.restart_with_position(restored_position_qty=Decimal("1"),restored_stop_qty=Decimal("0.5"),stream_fresh=True)
        assert not bad.safe and bad.halted
        good=await harness.restart_with_position(restored_position_qty=Decimal("1"),restored_stop_qty=Decimal("1"),stream_fresh=True)
        assert good.safe
    asyncio.run(run())
