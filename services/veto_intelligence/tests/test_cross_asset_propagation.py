from decimal import Decimal

from veto_intelligence.cross_asset_propagation import AssetReturnSeries, build_cross_asset_propagation_graph


def series(values):
    return tuple(Decimal(str(x)) for x in values)


def shifted(values, lag=1):
    base = tuple(values)
    return (Decimal("0"),) * lag + base[:-lag]


def deterministic_driver(n=48):
    vals = []
    seed = 17
    for _ in range(n):
        seed = (seed * 37 + 11) % 101
        vals.append(Decimal(seed - 50) / Decimal("10"))
    return tuple(vals)


def test_macro_driver_propagates_into_btc_then_eth():
    dxy = deterministic_driver()
    btc = shifted(dxy, 1)
    eth = shifted(btc, 1)
    graph = build_cross_asset_propagation_graph([
        AssetReturnSeries("DXY", "MACRO", dxy, 10),
        AssetReturnSeries("BTC", "CRYPTO_SPOT", btc, 10),
        AssetReturnSeries("ETH", "CRYPTO_SPOT", eth, 10),
    ], event_type="FOMC")
    assert graph.state == "CLEAR"
    assert graph.shock_origin == "MACRO"
    assert graph.origin_asset == "DXY"
    assert any(e.source_asset == "DXY" and e.target_asset == "BTC" for e in graph.edges)


def test_crypto_native_origin_is_detected():
    btc = deterministic_driver()
    eth = shifted(btc, 1)
    sol = shifted(btc, 2)
    weak_macro = tuple(Decimal("0") for _ in btc)
    graph = build_cross_asset_propagation_graph([
        AssetReturnSeries("US10Y", "MACRO", weak_macro, 10),
        AssetReturnSeries("BTC", "CRYPTO_SPOT", btc, 10),
        AssetReturnSeries("ETH", "CRYPTO_SPOT", eth, 10),
        AssetReturnSeries("SOL", "CRYPTO_SPOT", sol, 10),
    ])
    assert graph.shock_origin == "CRYPTO_NATIVE"
    assert graph.origin_asset == "BTC"


def test_stale_macro_series_cannot_be_used_as_origin():
    macro = deterministic_driver()
    btc = shifted(macro, 1)
    graph = build_cross_asset_propagation_graph([
        AssetReturnSeries("DXY", "MACRO", macro, 9999),
        AssetReturnSeries("BTC", "CRYPTO_SPOT", btc, 10),
    ])
    assert graph.state == "INSUFFICIENT"
    assert graph.origin_asset is None


def test_reciprocal_aligned_series_fail_closed_to_watch():
    a = deterministic_driver()
    graph = build_cross_asset_propagation_graph([
        AssetReturnSeries("BTC", "CRYPTO_SPOT", a, 10),
        AssetReturnSeries("ETH", "CRYPTO_SPOT", a, 10),
        AssetReturnSeries("SOL", "CRYPTO_SPOT", a, 10),
    ])
    assert graph.state == "WATCH"
    assert graph.shock_origin == "UNKNOWN"
