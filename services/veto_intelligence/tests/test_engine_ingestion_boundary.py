from __future__ import annotations

import asyncio
import unittest
from datetime import datetime, timezone

from veto_intelligence.engine import MAX_CONCURRENT_SCORE_TASKS, MarketSafetyEngine
from veto_intelligence.models import BookTop


class FakeStore:
    def __init__(self):
        self.books: list[tuple[BookTop, dict[str, float]]] = []
        self.pool = None

    async def write_book(self, book: BookTop, metrics: dict[str, float]) -> None:
        self.books.append((book, metrics))

    async def write_books(self, rows: list[tuple[BookTop, dict[str, float]]]) -> None:
        self.books.extend(rows)


class ScoringProbe:
    def __init__(self):
        self.calls: list[str] = []
        self.active = 0
        self.max_active = 0
        self.capacity_reached = asyncio.Event()
        self.release = asyncio.Event()

    async def __call__(self, symbol: str) -> None:
        self.calls.append(symbol)
        self.active += 1
        self.max_active = max(self.max_active, self.active)
        if self.active >= MAX_CONCURRENT_SCORE_TASKS:
            self.capacity_reached.set()
        try:
            await self.release.wait()
        finally:
            self.active -= 1


class EngineIngestionBoundaryTests(unittest.IsolatedAsyncioTestCase):
    def _book(self, symbol: str, price: float) -> BookTop:
        return BookTop(
            "bybit",
            symbol,
            datetime.now(timezone.utc),
            [(price, 2.0)],
            [(price + 0.1, 3.0)],
        )

    async def test_book_ack_does_not_wait_for_scoring(self):
        store = FakeStore()
        engine = MarketSafetyEngine(store)  # type: ignore[arg-type]
        started = asyncio.Event()
        release = asyncio.Event()

        async def slow_score(symbol: str) -> None:
            started.set()
            await release.wait()

        engine._maybe_score = slow_score  # type: ignore[method-assign]

        await asyncio.wait_for(engine.handle("book", self._book("BTC", 100.0)), timeout=0.2)
        await asyncio.wait_for(started.wait(), timeout=0.2)

        self.assertEqual(len(store.books), 1)
        self.assertIn("BTC", engine._score_tasks)

        release.set()
        await engine.close()

    async def test_book_batch_has_one_durability_boundary_then_schedules_each_symbol(self):
        store = FakeStore()
        engine = MarketSafetyEngine(store)  # type: ignore[arg-type]
        started: list[str] = []
        release = asyncio.Event()

        async def slow_score(symbol: str) -> None:
            started.append(symbol)
            await release.wait()

        engine._maybe_score = slow_score  # type: ignore[method-assign]
        books = [
            self._book("BTC", 100.0),
            self._book("ETH", 200.0),
            self._book("SOL", 300.0),
        ]
        await asyncio.wait_for(engine.handle("books", books), timeout=0.2)
        await asyncio.sleep(0)

        self.assertEqual(len(store.books), 3)
        self.assertEqual(set(engine.books), {"BTC", "ETH", "SOL"})
        self.assertEqual(set(started), {"BTC", "ETH", "SOL"})

        release.set()
        await asyncio.gather(*tuple(engine._score_tasks.values()))
        await engine.close()

    async def test_scoring_is_globally_bounded_without_limiting_raw_book_writes(self):
        store = FakeStore()
        engine = MarketSafetyEngine(store)  # type: ignore[arg-type]
        probe = ScoringProbe()
        engine._maybe_score = probe  # type: ignore[method-assign]
        symbols = ["BTC", "ETH", "SOL", "BNB", "XRP", "LINK"]

        for index, symbol in enumerate(symbols):
            await asyncio.wait_for(
                engine.handle("book", self._book(symbol, 100.0 + index)),
                timeout=0.2,
            )

        self.assertEqual(len(store.books), len(symbols))
        await asyncio.wait_for(probe.capacity_reached.wait(), timeout=0.5)
        self.assertLessEqual(probe.max_active, MAX_CONCURRENT_SCORE_TASKS)

        probe.release.set()
        tasks = tuple(engine._score_tasks.values())
        await asyncio.gather(*tasks)
        await engine.close()

    async def test_new_book_while_scoring_requests_one_fresh_rerun(self):
        store = FakeStore()
        engine = MarketSafetyEngine(store)  # type: ignore[arg-type]
        first_started = asyncio.Event()
        release_first = asyncio.Event()
        calls = 0

        async def score(symbol: str) -> None:
            nonlocal calls
            calls += 1
            if calls == 1:
                first_started.set()
                await release_first.wait()

        engine._maybe_score = score  # type: ignore[method-assign]

        await engine.handle("book", self._book("BTC", 100.0))
        await asyncio.wait_for(first_started.wait(), timeout=0.2)
        await engine.handle("book", self._book("BTC", 101.0))
        await engine.handle("book", self._book("BTC", 102.0))

        self.assertEqual(len(store.books), 3)
        self.assertIn("BTC", engine._score_pending)

        release_first.set()
        active = tuple(engine._score_tasks.values())
        await asyncio.gather(*active)
        await asyncio.sleep(0)

        self.assertEqual(calls, 2)
        self.assertNotIn("BTC", engine._score_pending)
        self.assertEqual(engine.books["BTC"].best_bid, 102.0)
        await engine.close()

    async def test_scoring_failure_never_rejects_successful_book_ingestion(self):
        store = FakeStore()
        engine = MarketSafetyEngine(store)  # type: ignore[arg-type]
        attempted = asyncio.Event()

        async def fail_score(symbol: str) -> None:
            attempted.set()
            raise TimeoutError("research path slow")

        engine._maybe_score = fail_score  # type: ignore[method-assign]

        await asyncio.wait_for(engine.handle("book", self._book("BTC", 100.0)), timeout=0.2)
        await asyncio.wait_for(attempted.wait(), timeout=0.2)
        tasks = tuple(engine._score_tasks.values())
        if tasks:
            await asyncio.gather(*tasks)

        self.assertEqual(len(store.books), 1)
        self.assertEqual(engine._score_pending, set())
        await engine.close()


if __name__ == "__main__":
    unittest.main()
