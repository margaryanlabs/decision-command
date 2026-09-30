import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence.db import VetoStore, _transaction_pool_dsn


class FakePool:
    def __init__(self):
        self.close = AsyncMock()


class TransactionPoolDsnTests(unittest.TestCase):
    def test_rewrites_explicit_supavisor_session_port(self):
        dsn = (
            "postgresql://postgres.project:secret@aws-0-eu-central-1.pooler.supabase.com"
            ":5432/postgres?sslmode=require"
        )
        runtime, transaction_mode = _transaction_pool_dsn(dsn)

        self.assertTrue(transaction_mode)
        self.assertIn(".pooler.supabase.com:6543/postgres", runtime)
        self.assertNotIn(":5432/postgres", runtime)
        self.assertTrue(runtime.endswith("?sslmode=require"))

    def test_rewrites_implicit_supavisor_session_port(self):
        dsn = (
            "postgresql://postgres.project:p%40ss@aws-0-eu-central-1.pooler.supabase.com"
            "/postgres"
        )
        runtime, transaction_mode = _transaction_pool_dsn(dsn)

        self.assertTrue(transaction_mode)
        self.assertEqual(
            runtime,
            "postgresql://postgres.project:p%40ss@aws-0-eu-central-1.pooler.supabase.com"
            ":6543/postgres",
        )

    def test_recognizes_existing_transaction_port(self):
        dsn = (
            "postgresql://postgres.project:secret@aws-0-eu-central-1.pooler.supabase.com"
            ":6543/postgres"
        )
        runtime, transaction_mode = _transaction_pool_dsn(dsn)

        self.assertTrue(transaction_mode)
        self.assertEqual(runtime, dsn)

    def test_leaves_direct_database_connection_unchanged(self):
        dsn = "postgresql://postgres:secret@db.project.supabase.co:5432/postgres"
        runtime, transaction_mode = _transaction_pool_dsn(dsn)

        self.assertFalse(transaction_mode)
        self.assertEqual(runtime, dsn)


class VetoStorePoolTests(unittest.IsolatedAsyncioTestCase):
    async def test_connect_isolates_critical_and_background_work(self):
        critical = FakePool()
        background = FakePool()
        admission_edge = FakePool()

        with patch(
            "veto_intelligence.db.asyncpg.create_pool",
            AsyncMock(side_effect=[critical, background, admission_edge]),
        ) as create_pool:
            store = VetoStore("postgresql://runtime")
            await store.connect()

        self.assertIs(store.pool, critical)
        self.assertIs(store.background_pool, background)
        self.assertIs(store.admission_edge_pool, admission_edge)
        self.assertEqual(create_pool.await_count, 3)
        self.assertEqual(
            create_pool.await_args_list[0].kwargs["max_size"],
            VetoStore.CRITICAL_POOL_MAX_SIZE,
        )
        self.assertEqual(
            create_pool.await_args_list[1].kwargs["max_size"],
            VetoStore.BACKGROUND_POOL_MAX_SIZE,
        )
        self.assertEqual(
            create_pool.await_args_list[2].kwargs["max_size"],
            VetoStore.ADMISSION_EDGE_POOL_MAX_SIZE,
        )
        self.assertEqual(create_pool.await_args_list[2].kwargs["command_timeout"], 30)

        await store.close()

        critical.close.assert_awaited_once_with()
        background.close.assert_awaited_once_with()
        admission_edge.close.assert_awaited_once_with()
        self.assertIsNone(store.pool)
        self.assertIsNone(store.background_pool)
        self.assertIsNone(store.admission_edge_pool)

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
        self.assertIsNone(store.admission_edge_pool)

    async def test_admission_edge_pool_failure_closes_existing_pools(self):
        critical = FakePool()
        background = FakePool()

        with patch(
            "veto_intelligence.db.asyncpg.create_pool",
            AsyncMock(side_effect=[critical, background, RuntimeError("edge unavailable")]),
        ):
            store = VetoStore("postgresql://runtime")
            with self.assertRaisesRegex(RuntimeError, "edge unavailable"):
                await store.connect()

        critical.close.assert_awaited_once_with()
        background.close.assert_awaited_once_with()
        self.assertIsNone(store.pool)
        self.assertIsNone(store.background_pool)
        self.assertIsNone(store.admission_edge_pool)


if __name__ == "__main__":
    unittest.main()
