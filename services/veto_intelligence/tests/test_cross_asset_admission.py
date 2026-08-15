from decimal import Decimal

from veto_intelligence.cross_asset_admission import assess_cross_asset_admission
from veto_intelligence.cross_asset_propagation import CrossAssetPropagationGraph


def graph(state="CLEAR", origin="MACRO", asset="DXY"):
    return CrossAssetPropagationGraph("FOMC", state, origin, asset, Decimal("0.8"), (), (), "x")


def test_clear_consistent_macro_propagation_allows_shadow_trade():
    d = assess_cross_asset_admission(graph(), trade_side="LONG", target_asset="BTC", target_impulse_bps=Decimal("12"), origin_impulse_bps=Decimal("5"))
    assert d.action == "ALLOW"


def test_directional_contradiction_blocks_trade():
    d = assess_cross_asset_admission(graph(), trade_side="LONG", target_asset="BTC", target_impulse_bps=Decimal("12"), origin_impulse_bps=Decimal("-4"))
    assert d.action == "NO_TRADE"


def test_unknown_origin_is_reduced_not_upgraded():
    d = assess_cross_asset_admission(graph(origin="UNKNOWN", asset=None), trade_side="LONG", target_asset="BTC", target_impulse_bps=Decimal("10"), origin_impulse_bps=None)
    assert d.action == "REDUCE"
    assert d.size_multiplier <= Decimal("0.25")


def test_fragmented_graph_fails_closed():
    d = assess_cross_asset_admission(graph(state="FRAGMENTED"), trade_side="SHORT", target_asset="BTC", target_impulse_bps=Decimal("-9"), origin_impulse_bps=Decimal("-3"))
    assert d.action == "NO_TRADE"
