from decimal import Decimal

from veto_intelligence.cross_asset_propagation import CrossAssetEdge, CrossAssetNode, CrossAssetPropagationGraph
from veto_intelligence.cross_asset_propagation_shift import assess_cross_asset_propagation_shift


def graph(origin_asset="DXY", shock_origin="MACRO", state="CLEAR", score="0.8", edge=("DXY", "BTC")):
    edges = (CrossAssetEdge(edge[0], edge[1], 1, Decimal("0.8"), Decimal("0.1"), Decimal("0.5"), Decimal("0.8")),)
    nodes = (
        CrossAssetNode(edge[0], "MACRO" if edge[0] in {"DXY", "US10Y", "NQ"} else "CRYPTO_SPOT", Decimal("0.5"), Decimal("0"), Decimal("0.5")),
        CrossAssetNode(edge[1], "CRYPTO_SPOT", Decimal("0"), Decimal("0.5"), Decimal("-0.5")),
    )
    return CrossAssetPropagationGraph("FOMC", state, shock_origin, origin_asset, Decimal(score), edges, nodes, "x")


def test_stable_cross_asset_topology_retains_trust():
    r = assess_cross_asset_propagation_shift(graph(), graph(score="0.7"))
    assert r.state == "STABLE"
    assert r.trust_multiplier > 0


def test_origin_asset_change_revokes_prior():
    r = assess_cross_asset_propagation_shift(graph(), graph(origin_asset="BTC", shock_origin="CRYPTO_NATIVE", edge=("BTC", "ETH")))
    assert r.state == "SHIFTED"
    assert r.trust_multiplier == 0


def test_topology_collapse_is_shifted():
    r = assess_cross_asset_propagation_shift(graph(), graph(origin_asset="DXY", shock_origin="MACRO", edge=("US10Y", "BTC")))
    assert r.state == "SHIFTED"
    assert r.edge_overlap == 0


def test_watch_graph_only_decays_prior():
    r = assess_cross_asset_propagation_shift(graph(), graph(state="WATCH", score="0.5"))
    assert r.state == "DECAYING"
    assert r.trust_multiplier <= Decimal("0.50")
