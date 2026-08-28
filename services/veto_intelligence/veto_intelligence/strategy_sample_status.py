from __future__ import annotations

import asyncpg

from .strategy_lab import DEFAULT_STRATEGIES


REQUIRED_PROSPECTIVE_HORIZONS = (900, 3600)


async def load_strategy_sample_statuses(conn: asyncpg.Connection, symbol: str) -> dict[str, str]:
    """Return conservative strategy status from prospective-only V162 evidence.

    Both required horizons must be QUALIFIED before the strategy is considered
    QUALIFIED. Any DECAYED horizon dominates. Missing V162 rollout fails closed
    at the caller and must never be interpreted as qualification.
    """
    rows = await conn.fetch(
        """select strategy_id,horizon_seconds,sample_status
           from veto.strategy_validation_summaries
           where upper(symbol)=upper($1)""",
        symbol,
    )
    by_strategy: dict[str, dict[int, str]] = {}
    for row in rows:
        by_strategy.setdefault(str(row["strategy_id"]), {})[int(row["horizon_seconds"])] = str(row["sample_status"]).upper()

    result: dict[str, str] = {}
    for spec in DEFAULT_STRATEGIES:
        statuses = by_strategy.get(spec.strategy_id, {})
        values = [statuses.get(horizon, "INSUFFICIENT") for horizon in REQUIRED_PROSPECTIVE_HORIZONS]
        if "DECAYED" in values:
            state = "DECAYED"
        elif all(value == "QUALIFIED" for value in values):
            state = "QUALIFIED"
        elif any(value in {"OBSERVED", "QUALIFIED"} for value in values):
            state = "OBSERVED"
        else:
            state = "INSUFFICIENT"
        result[spec.strategy_id] = state
    return result
