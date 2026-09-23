from veto_intelligence.kronos_market_data import (
    build_kronos_request_payload,
    canonical_base_symbol,
    closed_klines_from_binance_rows,
    closed_klines_from_bybit_rows,
    closed_klines_from_kraken_rows,
    veto_instrument_id,
)


def _row(ts: int, close: float = 100.0):
    return [
        str(ts),
        str(close - 1.0),
        str(close + 2.0),
        str(close - 2.0),
        str(close),
        "10",
        "1000",
    ]


def _binance_row(ts: int, close_ms: int, close: float = 100.0):
    return [
        ts,
        str(close - 1.0),
        str(close + 2.0),
        str(close - 2.0),
        str(close),
        "10",
        close_ms,
        "1000",
        12,
        "4",
        "400",
        "0",
    ]


def _kraken_row(ts_seconds: int, close: float = 100.0):
    return [
        ts_seconds,
        str(close - 1.0),
        str(close + 2.0),
        str(close - 2.0),
        str(close),
        str(close - 0.25),
        "10",
        12,
    ]


def test_symbol_normalization_matches_veto_runtime_identity() -> None:
    assert canonical_base_symbol("BTC-USDT:perpetual") == "BTC"
    assert canonical_base_symbol("ethusdt") == "ETH"
    assert veto_instrument_id("SOL") == "SOL-USDT:perpetual"


def test_only_closed_contiguous_bybit_klines_are_kept() -> None:
    interval_ms = 300_000
    rows = [_row(0 + interval_ms), _row(0), _row(2 * interval_ms)]
    closed = closed_klines_from_bybit_rows(
        rows,
        interval_seconds=300,
        now_ms=3 * interval_ms,
    )
    assert [row.timestamp_ms for row in closed] == [0, interval_ms, 2 * interval_ms]


def test_open_candle_is_excluded() -> None:
    interval_ms = 300_000
    rows = [_row(0), _row(interval_ms), _row(2 * interval_ms)]
    closed = closed_klines_from_bybit_rows(
        rows,
        interval_seconds=300,
        now_ms=2 * interval_ms + 1,
    )
    assert [row.timestamp_ms for row in closed] == [0, interval_ms]


def test_binance_fallback_keeps_only_closed_contiguous_candles() -> None:
    interval_ms = 300_000
    rows = [
        _binance_row(0, interval_ms - 1),
        _binance_row(interval_ms, 2 * interval_ms - 1, 101.0),
        _binance_row(2 * interval_ms, 3 * interval_ms - 1, 102.0),
    ]
    closed = closed_klines_from_binance_rows(
        rows,
        interval_seconds=300,
        now_ms=3 * interval_ms,
    )
    assert [row.timestamp_ms for row in closed] == [0, interval_ms, 2 * interval_ms]
    assert closed[-1].amount == 1000.0


def test_binance_open_candle_is_excluded() -> None:
    interval_ms = 300_000
    rows = [
        _binance_row(0, interval_ms - 1),
        _binance_row(interval_ms, 2 * interval_ms - 1),
        _binance_row(2 * interval_ms, 3 * interval_ms - 1),
    ]
    closed = closed_klines_from_binance_rows(
        rows,
        interval_seconds=300,
        now_ms=2 * interval_ms,
    )
    assert [row.timestamp_ms for row in closed] == [0, interval_ms]


def test_kraken_fallback_keeps_only_closed_contiguous_candles() -> None:
    interval_ms = 300_000
    rows = [
        _kraken_row(0),
        _kraken_row(300, 101.0),
        _kraken_row(600, 102.0),
    ]
    closed = closed_klines_from_kraken_rows(
        rows,
        interval_seconds=300,
        now_ms=3 * interval_ms,
    )
    assert [row.timestamp_ms for row in closed] == [0, interval_ms, 2 * interval_ms]
    assert closed[-1].amount > 0


def test_kraken_open_candle_is_excluded() -> None:
    interval_ms = 300_000
    rows = [_kraken_row(0), _kraken_row(300), _kraken_row(600)]
    closed = closed_klines_from_kraken_rows(
        rows,
        interval_seconds=300,
        now_ms=2 * interval_ms,
    )
    assert [row.timestamp_ms for row in closed] == [0, interval_ms]


def test_gap_fails_closed() -> None:
    interval_ms = 300_000
    rows = [_row(0), _row(2 * interval_ms)]
    try:
        closed_klines_from_bybit_rows(rows, interval_seconds=300, now_ms=3 * interval_ms)
    except ValueError as exc:
        assert "time gap" in str(exc)
    else:
        raise AssertionError("gapped market history must fail closed")


def test_request_payload_has_no_trading_authority_fields() -> None:
    interval_ms = 300_000
    rows = tuple(
        closed_klines_from_bybit_rows(
            [_row(i * interval_ms, 100.0 + i) for i in range(64)],
            interval_seconds=300,
            now_ms=65 * interval_ms,
        )
    )
    payload = build_kronos_request_payload("BTC", rows, pred_len=12, sample_count=4)
    assert payload["instrument_id"] == "BTC-USDT:perpetual"
    assert payload["interval_seconds"] == 300
    assert payload["source"] == "public-closed-klines-v3-multisource"
    assert len(payload["candles"]) == 64
    assert "execution" not in payload
    assert "order" not in payload
