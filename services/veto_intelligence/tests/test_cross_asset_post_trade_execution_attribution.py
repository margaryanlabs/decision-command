from decimal import Decimal

from veto_intelligence.cross_asset_post_trade_execution_attribution import ExecutionAttributionObservation, attribute_post_trade_execution


def fill(fid, venue, notional, spread, fee, slip, impact, latency, routing, recovery, pnl, prov=None):
    return ExecutionAttributionObservation(
        fid, venue, Decimal(str(notional)), Decimal(str(spread)), Decimal(str(fee)),
        Decimal(str(slip)), Decimal(str(impact)), Decimal(str(latency)), Decimal(str(routing)),
        Decimal(str(recovery)), Decimal(str(pnl)), prov or f"p-{fid}",
    )


def test_full_cost_decomposition_and_routing_benefit():
    r = attribute_post_trade_execution([
        fill("f1", "Binance", 60, 1, 2, 1, 1, 0.2, 0.5, 0, 10),
        fill("f2", "Bybit", 40, 2, 2, 2, 1, 0.4, 0.3, 0.5, 5),
    ])
    assert r.state == "ATTRIBUTED"
    assert r.total_notional == Decimal("100")
    assert r.total_execution_cost_bps == (
        r.weighted_spread_bps + r.weighted_fee_bps + r.weighted_slippage_bps +
        r.weighted_impact_bps + r.weighted_latency_bps + r.weighted_recovery_bps -
        r.weighted_routing_effect_bps
    )
    assert r.total_realized_pnl == Decimal("15")


def test_dominant_driver_not_hidden_by_routing_benefit():
    r = attribute_post_trade_execution([
        fill("f1", "Binance", 100, 0.5, 0.5, 1, 7, 0.2, 3, 0, 0),
    ])
    assert r.dominant_cost_driver == "MARKET_IMPACT"
    assert r.weighted_routing_effect_bps == Decimal("3")


def test_recovery_cost_is_attributed_separately():
    r = attribute_post_trade_execution([
        fill("f1", "OKX", 100, 1, 1, 1, 1, 0.1, 0, 5, -2),
    ])
    assert r.weighted_recovery_bps == Decimal("5")
    assert r.dominant_cost_driver == "RECOVERY"


def test_duplicate_fill_provenance_contaminates():
    r = attribute_post_trade_execution([
        fill("f1", "Binance", 50, 1, 1, 1, 1, 0, 0, 0, 0, prov="same"),
        fill("f2", "Bybit", 50, 1, 1, 1, 1, 0, 0, 0, 0, prov="same"),
    ])
    assert r.state == "CONTAMINATED"


def test_bad_closure_provenance_blocks():
    r = attribute_post_trade_execution([
        fill("f1", "Binance", 50, 1, 1, 1, 1, 0, 0, 0, 0),
    ], closure_provenance_valid=False)
    assert r.state == "BLOCKED"


def test_empty_terminal_fill_set_is_partial():
    r = attribute_post_trade_execution([])
    assert r.state == "PARTIAL"
