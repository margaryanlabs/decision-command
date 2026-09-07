from veto_intelligence.public_projection_runner import (
    DECISION_MEMORY_INTERVAL_SECONDS,
    DECISION_MEMORY_MIN_SLEEP_SECONDS,
    _decision_memory_sleep_seconds,
)
from veto_intelligence.replay_memory_publisher import MEMORY_VALIDITY


def test_decision_memory_cadence_is_slower_than_snapshot_validity() -> None:
    assert DECISION_MEMORY_INTERVAL_SECONDS >= MEMORY_VALIDITY.total_seconds()


def test_decision_memory_releases_a_quiet_window_after_long_cycle() -> None:
    assert _decision_memory_sleep_seconds(
        interval_seconds=180.0,
        elapsed_seconds=175.0,
    ) == DECISION_MEMORY_MIN_SLEEP_SECONDS
    assert _decision_memory_sleep_seconds(
        interval_seconds=180.0,
        elapsed_seconds=60.0,
    ) == 120.0
