import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence.connection import open_connection


class FakeConnection:
    def __init__(self):
        self.closed = False

    async def fetchval(self, query):
        return query

    async def close(self):
        self.closed = True


class FakePool:
    def __init__(self, connection):
        self.connection = connection
        self.acquire_count = 0
        self.release_count = 0

    async def acquire(self):
        self.acquire_count += 1
        return self.connection

    async def release(self, connection):
        if connection is not self.connection:
            raise AssertionError("Released an unknown connection")
        self.release_count += 1


class ManagedConnectionTests(unittest.IsolatedAsyncioTestCase):
    async def test_pool_connection_is_returned_instead_of_closed(self):
        raw = FakeConnection()
        pool = FakePool(raw)

        conn = await open_connection(pool)
        self.assertEqual(await conn.fetchval("select 1"), "select 1")
        await conn.close()
        await conn.close()

        self.assertEqual(pool.acquire_count, 1)
        self.assertEqual(pool.release_count, 1)
        self.assertFalse(raw.closed)

    async def test_dsn_connection_is_closed_normally(self):
        raw = FakeConnection()
        with patch(
            "veto_intelligence.connection.asyncpg.connect",
            AsyncMock(return_value=raw),
        ) as connect:
            conn = await open_connection("postgres://runtime")
            await conn.close()

        connect.assert_awaited_once_with("postgres://runtime", statement_cache_size=100)
        self.assertTrue(raw.closed)


if __name__ == "__main__":
    unittest.main()
