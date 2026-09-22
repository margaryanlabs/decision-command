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
    assert "cycle_key = int(datetime.now(timezone.utc).timestamp() // FAST_SENSOR_REFRESH_SECONDS)" in source
    assert "fast_row = await self._fast_evidence_row" in source
    assert source.index("fast_row = await self._fast_evidence_row") < source.index("fetch_closed_bybit_klines")
    assert "load_recent_provider_evidence" in source
    assert '"KRONOS"' in source
    assert "RECENT_KRONOS_AGE_SECONDS" in source
    assert "self._last_kronos_candle[symbol] = latest_ts" in source


def test_fast_consensus_reuses_only_bounded_fresh_provider_windows() -> None:
    from pathlib import Path

    source = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "multimodel_input_loader.py"
    ).read_text(encoding="utf-8")
    assert "RECENT_KRONOS_AGE_SECONDS = 15 * 60" in source
    assert "RECENT_FINGPT_AGE_SECONDS = 2 * 60 * 60" in source
    assert "observed_at >= $3" in source
    assert "order by observed_at desc" in source
