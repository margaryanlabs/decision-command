from __future__ import annotations

from pathlib import Path

import httpx


async def ensure_clickhouse_schema(
    endpoint: str,
    database: str,
    username: str,
    password: str,
) -> int:
    if not endpoint:
        raise RuntimeError("ClickHouse endpoint is required")
    schema_path = Path("/app/clickhouse/schema.sql")
    if not schema_path.exists():
        raise RuntimeError(f"ClickHouse schema not found at {schema_path}")
    sql = schema_path.read_text(encoding="utf-8")
    statements = [part.strip() for part in sql.split(";") if part.strip()]
    async with httpx.AsyncClient(auth=(username, password), timeout=30.0) as client:
        probe = await client.post(
            endpoint,
            params={"database": database, "query": "SELECT 1"},
        )
        probe.raise_for_status()
        applied = 0
        for statement in statements:
            response = await client.post(
                endpoint,
                params={"database": database},
                content=statement.encode("utf-8"),
                headers={"Content-Type": "text/plain; charset=utf-8"},
            )
            response.raise_for_status()
            applied += 1
    return applied
