"""Non-invasive scoring stall telemetry regression.

A hot Bybit book stream must never be mistaken for healthy market scoring:
we report the *phase* and time without a completed scoring attempt rather than
attempting an unsafe task restart or inventing model observations.
"""
from __future__ import annotations
import asyncio
import unittest
from unittest.mock import patch

from veto_intelligence.engine import MarketSafetyEngine


class ScoreStallObservabilityTests(unittest.IsolatedAsyncioTestCase):
    async def test_queue_stall_is_visible_without_cancelling_source_or_score(self):
        engine = MarketSafetyEngine(None)  # type: ignore[arg-type]
        engine._score_slots = asyncio.Semaphore(0)
        called = asyncio.Event()

        async def score(symbol: str) -> None:
            called.set()

        engine._maybe_score = score  # type: ignore[method-assign]
        with (patch("veto_intelligence.engine.SCORE_STALL_REPORT_SECONDS", 0.01),
              patch("veto_intelligence.engine.SCORE_STALL_REPEAT_SECONDS", 60.0),
              patch("builtins.print") as output):
            engine._schedule_score("ETH")
            await asyncio.sleep(0.03)
            engine._schedule_score("ETH")
            engine._schedule_score("ETH")  # throttles duplicate reporting
            stall_messages = [
                str(call.args[0]) for call in output.call_args_list
                if call.args and "market-score stalled [ETH]" in str(call.args[0])
            ]
            self.assertEqual(len(stall_messages), 1)
            self.assertIn("phase=WAITING_SLOT", stall_messages[0])
            self.assertIn("fresh_book_pending=True", stall_messages[0])
            self.assertFalse(called.is_set())
        engine._score_slots.release()
        await asyncio.wait_for(called.wait(), timeout=0.5)
        await engine.close()

    async def test_active_score_is_reported_but_never_forcibly_restart(self):
        engine = MarketSafetyEngine(None)  # type: ignore[arg-type]
        started, release = asyncio.Event(), asyncio.Event()
        calls = 0

        async def score(symbol: str) -> None:
            nonlocal calls
            calls += 1
            started.set()
            await release.wait()

        engine._maybe_score = score  # type: ignore[method-assign]
        with (patch("veto_intelligence.engine.SCORE_STALL_REPORT_SECONDS", 0.01),
              patch("builtins.print") as output):
            engine._schedule_score("AAVE")
            await asyncio.wait_for(started.wait(), 0.5)
            await asyncio.sleep(0.03)
            engine._schedule_score("AAVE")
            self.assertTrue(any(
                "market-score stalled [AAVE]: phase=SCORING" in str(c.args[0])
                for c in output.call_args_list if c.args
            ))
            self.assertEqual(calls, 1)
        release.set()
        await asyncio.wait_for(engine.close(), 0.5)


if __name__ == "__main__":
    unittest.main()
