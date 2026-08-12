import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence.db import VetoStore


class FakePool:
    def __init__(self):
        self.close = AsyncMock()


class VetoStorePoolTests(unittest.IsolatedAsyncioTestCase):
    async def test_connect_isolates_critical_and_background_work(self):
        critical = FakePool()
        background = FakePool()

        with patch(
            "veto_intelligence.db.asyncpg.create_pool",
            AsyncMock(side_effect=[critical, background]),
        ) as create_pool:
            store = VetoStore("postgresql://runtime")
            await store.connect()

        self.assertIs(store.pool, critical)
        self.assertIs(store.background_pool, background)
        self.assertEqual(create_pool.await_count, 2)
        self.assertEqual(
            create_pool.await_args_list[0].kwargs["max_size"],
            VetoStore.CRITICAL_POOL_MAX_SIZE,
        )
        self.assertEqual(
            create_pool.await_args_list[1].kwargs["max_size"],
            VetoStore.BACKGROUND_POOL_MAX_SIZE,
        )

        await store.close()

        critical.close.assert_awaited_once_with()
        background.close.assert_awaited_once_with()
        self.assertIsNone(store.pool)
        self.assertIsNone(store.background_pool)

    async def test_background_pool_failure_closes_critical_pool(self):
        critical = FakePool()

        with patch(
            "veto_intelligence.db.asyncpg.create_pool",
            AsyncMock(side_effect=[critical, RuntimeError("background unavailable")]),
        ):
            store = VetoStore("postgresql://runtime")
            with self.assertRaisesRegex(RuntimeError, "background unavailable"):
                await store.connect()

        critical.close.assert_awaited_once_with()
        self.assertIsNone(store.pool)
        self.assertIsNone(store.background_pool)


if __name__ == "__main__":
    unittest.main()
