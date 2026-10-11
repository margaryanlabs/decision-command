"""Prevent scientific shadow evaluation from starving live market persistence.

These tests use fake background work only: no real database, order, or wallet.
"""
from __future__ import annotations

import asyncio
from unittest.mock import patch

from veto_intelligence import main as worker


class FakeStore:
    background_pool = object()


def test_shadow_round_is_serial_fair_and_failure_sleeps_longer() -> None:
    async def scenario() -> None:
        active = 0
        max_active = 0
        attempted: list[str] = []
        delays: list[float] = []

        async def versions(store: object) -> tuple[str, ...]:
            return ("shadow-slow", "shadow-healthy")

        async def evaluate(pool: object, *, model_version: str) -> int:
            nonlocal active, max_active
            active += 1
            max_active = max(max_active, active)
            attempted.append(model_version)
            try:
                if model_version == "shadow-slow":
                    raise TimeoutError("DB resource pressure")
                return 2
            finally:
                active -= 1

        async def pause(seconds: float) -> None:
            delays.append(seconds)
            if len(delays) >= 2:
                raise asyncio.CancelledError

        with (
            patch.object(worker, "_research_versions", versions),
            patch.object(worker, "evaluate_due_signals", evaluate),
            patch.object(worker, "_shadow_pause", pause),
        ):
            try:
                await worker.shadow_loop(FakeStore())  # type: ignore[arg-type]
            except asyncio.CancelledError:
                pass
        assert attempted == ["shadow-slow", "shadow-healthy"]
        assert max_active == 1
        assert delays == [
            worker.SHADOW_MODEL_FAILURE_QUIET_SECONDS,
            worker.SHADOW_MODEL_QUIET_SECONDS,
        ]
        assert worker.SHADOW_MODEL_QUIET_SECONDS >= 10

    asyncio.run(scenario())


def test_registry_failure_does_not_schedule_evaluation_without_models() -> None:
    async def scenario() -> None:
        waits: list[float] = []

        async def no_registry(store: object) -> tuple[str, ...]:
            raise TimeoutError("pool overloaded")

        async def must_not_evaluate(pool: object, *, model_version: str) -> None:
            raise AssertionError("no model was obtained")

        async def pause(seconds: float) -> None:
            waits.append(seconds)
            raise asyncio.CancelledError

        with (
            patch.object(worker, "_research_versions", no_registry),
            patch.object(worker, "evaluate_due_signals", must_not_evaluate),
            patch.object(worker, "_shadow_pause", pause),
        ):
            try:
                await worker.shadow_loop(FakeStore())  # type: ignore[arg-type]
            except asyncio.CancelledError:
                pass
        assert waits == [worker.SHADOW_MODEL_FAILURE_QUIET_SECONDS]

    asyncio.run(scenario())
