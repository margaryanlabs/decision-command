from __future__ import annotations

from typing import Any

import asyncpg

ConnectionSource = str | asyncpg.Pool


class ManagedConnection:
    """A connection whose close operation returns it to its source pool."""

    __slots__ = ("_connection", "_pool")

    def __init__(
        self,
        connection: asyncpg.Connection,
        pool: asyncpg.Pool | None = None,
    ) -> None:
        self._connection: asyncpg.Connection | None = connection
        self._pool = pool

    def __getattr__(self, name: str) -> Any:
        if self._connection is None:
            raise RuntimeError("Database connection is already closed.")
        return getattr(self._connection, name)

    async def close(self) -> None:
        connection = self._connection
        if connection is None:
            return
        self._connection = None
        if self._pool is None:
            await connection.close()
        else:
            await self._pool.release(connection)


async def open_connection(source: ConnectionSource) -> ManagedConnection:
    """Open a standalone connection or borrow one from the shared worker pool."""
    if isinstance(source, str):
        return ManagedConnection(await asyncpg.connect(source))
    return ManagedConnection(await source.acquire(), source)
