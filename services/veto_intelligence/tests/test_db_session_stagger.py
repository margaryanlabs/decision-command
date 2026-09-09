from __future__ import annotations

import asyncio

import pytest

from veto_intelligence.cross_asset_context import (
    CROSS_ASSET_CONTEXT_STARTUP_DELAY_SECONDS,
    cross_asset_context_worker,
)
from veto_intelligence.outcome_worker import (
    OUTCOME_WORKER_STARTUP_DELAY_SECONDS,
    outcome_loop,
)
from veto_intelligence.proof_runner import PROOF_STARTUP_DELAY_SECONDS, proof_loop
from veto_intelligence.public_projection_runner import (
    DECISION_MEMORY_MAX_BURST_SECONDS,
    DECISION_MEMORY_STARTUP_DELAY_SECONDS,
    PUBLIC_PROJECTION_STARTUP_DELAY_SECONDS,
    decision_memory_burst_worker,
    public_projection_worker,
)


def test_noncritical_database_consumers_are_staggered_after_startup() -> None:
    assert PUBLIC_PROJECTION_STARTUP_DELAY_SECONDS >= 20
    assert CROSS_ASSET_CONTEXT_STARTUP_DELAY_SECONDS >= 30
    assert PROOF_STARTUP_DELAY_SECONDS >= 45
    assert OUTCOME_WORKER_STARTUP_DELAY_SECONDS >= 45
    assert DECISION_MEMORY_STARTUP_DELAY_SECONDS >= 60


def test_decision_memory_burst_is_hard_bounded() -> None:
    assert 0 < DECISION_MEMORY_MAX_BURST_SECONDS <= DECISION_MEMORY_STARTUP_DELAY_SECONDS


def test_negative_startup_delays_fail_fast_without_opening_database_sessions() -> None:
    async def exercise() -> None:
        with pytest.raises(ValueError, match="startup_delay_seconds"):
            await public_projection_worker("postgresql://unused", ["BTC"], startup_delay_seconds=-1)
        with pytest.raises(ValueError, match="startup_delay_seconds"):
            await cross_asset_context_worker("postgresql://unused", startup_delay_seconds=-1)
        with pytest.raises(ValueError, match="startup_delay_seconds"):
            await proof_loop("postgresql://unused", startup_delay_seconds=-1)
        with pytest.raises(ValueError, match="startup_delay_seconds"):
            await outcome_loop(
                "postgresql://unused",
                object(),  # type: ignore[arg-type]
                worker_id="test",
                startup_delay_seconds=-1,
            )
        with pytest.raises(ValueError, match="max_burst_seconds"):
            await decision_memory_burst_worker(
                "postgresql://unused",
                ["BTC"],
                startup_delay_seconds=0,
                max_burst_seconds=0,
            )

    asyncio.run(exercise())
