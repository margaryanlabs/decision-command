from decimal import Decimal

from veto_intelligence.shadow_execution import BookLevel, BookSnapshot, resolve_shadow_trade, simulate_market_fill


def test_market_fill_walks_depth_and_computes_vwap():
    book = BookSnapshot(
        bids=[BookLevel(Decimal("99"), Decimal("2"))],
        asks=[BookLevel(Decimal("101"), Decimal("1")), BookLevel(Decimal("102"), Decimal("2"))],
    )
    fill = simulate_market_fill(book, side="BUY", quantity=Decimal("2"))
    assert fill.filled_qty == Decimal("2")
    assert fill.vwap == Decimal("101.5")
    assert fill.unfilled_qty == Decimal("0")
    assert fill.slippage_bps_vs_mid is not None
    assert fill.slippage_bps_vs_mid > 0


def test_market_fill_reports_partial_depth():
    book = BookSnapshot(
        bids=[BookLevel(Decimal("99"), Decimal("1"))],
        asks=[BookLevel(Decimal("101"), Decimal("0.5"))],
    )
    fill = simulate_market_fill(book, side="BUY", quantity=Decimal("1"))
    assert fill.filled_qty == Decimal("0.5")
    assert fill.unfilled_qty == Decimal("0.5")


def test_first_touch_stop_wins_and_costs_reduce_pnl():
    book = BookSnapshot(
        bids=[BookLevel(Decimal("99.9"), Decimal("10"))],
        asks=[BookLevel(Decimal("100.1"), Decimal("10"))],
    )
    fill = simulate_market_fill(book, side="BUY", quantity=Decimal("1"))
    result = resolve_shadow_trade(
        side="BUY",
        entry_fill=fill,
        stop_price=Decimal("99"),
        target_price=Decimal("103"),
        future_prices=[Decimal("100.5"), Decimal("98.8"), Decimal("104")],
        taker_fee_bps=Decimal("2"),
    )
    assert result.exit_reason == "STOP"
    assert result.exit_price == Decimal("99")
    assert result.net_pnl_usd < result.gross_pnl_usd
    assert result.mae_bps < 0


def test_target_wins_when_touched_first():
    book = BookSnapshot(
        bids=[BookLevel(Decimal("99.9"), Decimal("10"))],
        asks=[BookLevel(Decimal("100.1"), Decimal("10"))],
    )
    fill = simulate_market_fill(book, side="SELL", quantity=Decimal("1"))
    result = resolve_shadow_trade(
        side="SELL",
        entry_fill=fill,
        stop_price=Decimal("101"),
        target_price=Decimal("97"),
        future_prices=[Decimal("98"), Decimal("96.9"), Decimal("102")],
        taker_fee_bps=Decimal("2"),
    )
    assert result.exit_reason == "TARGET"
    assert result.net_pnl_usd > 0
    assert result.mfe_bps > 0
