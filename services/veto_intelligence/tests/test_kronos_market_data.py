from veto_intelligence.kronos_market_data import (
    build_kronos_request_payload,
    canonical_base_symbol,
    closed_klines_from_bybit_rows,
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
    assert len(payload["candles"]) == 64
    assert "execution" not in payload
    assert "order" not in payload
