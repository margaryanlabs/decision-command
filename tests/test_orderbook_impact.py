from services.veto_intelligence.veto_intelligence.orderbook_impact import BookLevel,BookSnapshot,capacity_at_slippage,estimate_fill


def book():
    return BookSnapshot(
        venue="binance",instrument_id="BTCUSDT",
        bids=(BookLevel(99.99,5),BookLevel(99.95,10)),
        asks=(BookLevel(100.01,5),BookLevel(100.05,10),BookLevel(100.20,20)),
    )


def test_small_buy_stays_near_top_of_book():
    # Quantities are base units: this fixture has only $3,504.55 of ask depth.
    fill=estimate_fill(book(),side="BUY",notional_usd=1_000)
    assert fill.fill_ratio==1.0
    assert fill.slippage_bps is not None
    assert fill.slippage_bps < 5


def test_large_order_consumes_multiple_levels():
    fill=estimate_fill(book(),side="BUY",notional_usd=120_000)
    assert fill.levels_consumed>=2
    assert fill.filled_notional_usd == 3504.55
    assert fill.fill_ratio < 1.0
    assert fill.slippage_bps is not None and fill.slippage_bps>0


def test_capacity_respects_slippage_threshold():
    cap=capacity_at_slippage(book(),side="BUY",maximum_slippage_bps=5)
    assert cap>0
    assert cap < 300_000
