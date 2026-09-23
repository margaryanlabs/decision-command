from veto_intelligence.multimodel_input_loader import veto_core_direction_score


def test_veto_core_long_and_short_map_to_bounded_direction() -> None:
    assert veto_core_direction_score(
        direction="long",
        score=80,
        candidate_decision="ENTER_LONG",
    ) == 0.8
    assert veto_core_direction_score(
        direction="short",
        score=65,
        candidate_decision="WAIT",
    ) == -0.65


def test_veto_is_not_reinterpreted_as_opposite_direction() -> None:
    assert veto_core_direction_score(
        direction="long",
        score=90,
        candidate_decision="VETO",
    ) is None


def test_invalid_direction_does_not_create_directional_evidence() -> None:
    assert veto_core_direction_score(
        direction="neutral",
        score=90,
        candidate_decision="WAIT",
    ) is None


def test_loader_keeps_fast_and_kronos_sensor_cursors_separate() -> None:
    from pathlib import Path

    source = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "multimodel_input_loader.py"
    ).read_text(encoding="utf-8")
    assert "self._last_fast_cycle" in source
    assert "self._last_kronos_candle" in source
    assert "async def load_fast_rows" in source
    assert "async def load_next_kronos_rows" in source
    assert "await asyncio.gather(*(load_one(symbol) for symbol in self.symbols))" in source
    assert "await asyncio.gather(*(prepare(symbol) for symbol in self.symbols))" in source
    assert "self._last_kronos_candle[symbol] = latest_ts" in source


def test_production_worker_runs_fast_and_kronos_loops_independently() -> None:
    from pathlib import Path

    source = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "multimodel_worker.py"
    ).read_text(encoding="utf-8")
    assert '"VETO_MULTIMODEL_FAST_INTERVAL_SECONDS"' in source
    assert "loader.load_fast_rows" in source
    assert "loader.load_next_kronos_rows" in source
    assert "await asyncio.gather(" in source
