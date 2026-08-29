from __future__ import annotations

import asyncio
import os

import asyncpg

from .chatgpt_production_config import validate_provider_sync_config
from .chatgpt_provider_credential_db import DatabaseCredentialStore
from .chatgpt_provider_sync_scheduler import run_provider_sync_forever


async def _run() -> None:
    config = validate_provider_sync_config()
    if not config.ready:
        raise RuntimeError("provider sync configuration invalid: " + "; ".join(config.errors))

    dsn = os.getenv("VETO_DB_URL", "").strip()
    if not dsn:
        raise RuntimeError("VETO_DB_URL is required for provider sync worker")
    pool = await asyncpg.create_pool(dsn, min_size=1, max_size=3, command_timeout=20)
    try:
        resolver = DatabaseCredentialStore(pool)
        await run_provider_sync_forever(pool, credential_resolver=resolver)
    finally:
        await pool.close()


def main() -> None:
    asyncio.run(_run())


if __name__ == "__main__":
    main()
