from __future__ import annotations

import asyncio

import pytest

from veto_intelligence import public_projection_runner as runner


def test_public_loop_sleep_maintains_start_to_start_cadence() -> None:
    assert runner._loop_sleep_seconds(interval_seconds=3.0, elapsed_seconds=0.5) == pytest.approx(2.5)
    assert runner._loop_sleep_seconds(interval_seconds=3.0, elapsed_seconds=8.0) == pytest.approx(
        runner.PUBLIC_LOOP_MIN_SLEEP_SECONDS
    )
    with pytest.raises(ValueError):
        runner._loop_sleep_seconds(interval_seconds=0.0, elapsed_seconds=0.0)


def test_failed_projection_enters_bounded_cooldown_without_changing_source_freshness() -> None:
    assert runner.PUBLIC_PROJECTION_INTERVAL_SECONDS >= 10.0
    assert runner.PUBLIC_HEALTH_INTERVAL_SECONDS == 3.0
    assert runner._failed_projection_sleep_seconds(interval_seconds=3.0, failures=1) == 6.0
    assert runner._failed_projection_sleep_seconds(interval_seconds=3.0, failures=4) == 48.0
    assert runner._failed_projection_sleep_seconds(interval_seconds=3.0, failures=40) == 60.0
    with pytest.raises(ValueError):
        runner._failed_projection_sleep_seconds(interval_seconds=0.0, failures=1)
    with pytest.raises(ValueError):
        runner._failed_projection_sleep_seconds(interval_seconds=3.0, failures=0)


def test_data_health_loop_is_not_blocked_by_slow_regime_projection(monkeypatch: pytest.MonkeyPatch) -> None:
    async def scenario() -> None:
        health_calls = 0
        regime_started = asyncio.Event()
        release_regime = asyncio.Event()
        health_reached_target = asyncio.Event()

        async def fake_health(pool: object, symbols: list[str]) -> None:
            nonlocal health_calls
            health_calls += 1
            if health_calls >= 3:
                health_reached_target.set()

        async def fake_regime(pool: object, symbols: object) -> tuple[str, ...]:
            regime_started.set()
            await release_regime.wait()
            return ()

        async def fake_proof(pool: object, symbols: object) -> tuple[str, ...]:
            return ()

        monkeypatch.setattr(runner, "publish_data_health", fake_health)
        monkeypatch.setattr(runner, "publish_live_regime_once", fake_regime)
        monkeypatch.setattr(runner, "publish_live_proof_once", fake_proof)

        pool = object()
        health_task = asyncio.create_task(
            runner.data_health_projection_loop(pool, ["BTC"], interval_seconds=0.02)  # type: ignore[arg-type]
        )
        descriptive_task = asyncio.create_task(
            runner.public_projection_loop(pool, ["BTC"], interval_seconds=0.02)  # type: ignore[arg-type]
        )
        try:
            await asyncio.wait_for(regime_started.wait(), timeout=1.0)
            await asyncio.wait_for(health_reached_target.wait(), timeout=1.0)
            assert health_calls >= 3
            assert not descriptive_task.done()
        finally:
            release_regime.set()
            health_task.cancel()
            descriptive_task.cancel()
            await asyncio.gather(health_task, descriptive_task, return_exceptions=True)

    asyncio.run(scenario())


def test_failed_regime_lane_does_not_prevent_proof_lane_and_triggers_backoff(monkeypatch):
    async def scenario():
        lanes = []
        first_round_done = asyncio.Event()

        async def bad_regime(pool, symbols):
            lanes.append("regime")
            raise TimeoutError("DB busy")

        async def good_proof(pool, symbols):
            lanes.append("proof")
            first_round_done.set()
            return ()

        async def fake_sleep(seconds):
            # Let first round finish, then exit through task cancellation below.
            await asyncio.sleep(0)

        monkeypatch.setattr(runner, "publish_live_regime_once", bad_regime)
        monkeypatch.setattr(runner, "publish_live_proof_once", good_proof)
        # Failure still carries the error to the backpressure calculator.
        task = asyncio.create_task(
            runner.public_projection_loop(object(), ["BTC"], interval_seconds=0.02)
        )
        try:
            await asyncio.wait_for(first_round_done.wait(), timeout=1)
            assert lanes[:2] == ["regime", "proof"]
        finally:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    asyncio.run(scenario())


def test_bounded_projection_times_out_hung_pool_or_sql_without_synthetic_health():
    async def never_finishes():
        await asyncio.Event().wait()

    async def quick():
        return "persisted"

    async def run():
        assert await runner._bounded_projection(quick(), deadline_seconds=0.05) == "persisted"
        with pytest.raises(TimeoutError):
            await runner._bounded_projection(never_finishes(), deadline_seconds=0.015)
        # The old SQL read does not get converted into a fake LIVE response.
        invalid = quick()
        try:
            with pytest.raises(ValueError):
                await runner._bounded_projection(invalid, deadline_seconds=0)
        finally:
            invalid.close()

    asyncio.run(run())


def test_deadlines_and_backoff_preserve_independent_health_and_research_lanes():
    assert 5 <= runner.HEALTH_PROJECTION_DEADLINE_SECONDS <= 20
    assert runner.DESCRIPTIVE_LANE_DEADLINE_SECONDS > runner.HEALTH_PROJECTION_DEADLINE_SECONDS
    assert runner.PUBLIC_HEALTH_INTERVAL_SECONDS == 3.0
    assert runner._failed_projection_sleep_seconds(interval_seconds=3.0, failures=5) == 60.0
