from decimal import Decimal

from veto_intelligence.cross_asset_multihop import MultiHopPropagationAssessment, PropagationHopAssessment
from veto_intelligence.cross_asset_multihop_gate import assess_multihop_admission


def partial_path():
    return MultiHopPropagationAssessment(
        "PARTIAL", "DXY", "ETH", Decimal("0.3"), Decimal("0.8"),
        (("BTC", "ETH"),), (("DXY", "BTC"),), (), Decimal("0.35"),
        (
            PropagationHopAssessment("DXY", "BTC", "ALREADY_PRICED", Decimal("10"), Decimal("9.5"), Decimal("0.95"), Decimal("0"), Decimal("0.9"), "priced"),
            PropagationHopAssessment("BTC", "ETH", "IN_WINDOW", Decimal("6"), Decimal("2"), Decimal("0.33"), Decimal("0.35"), Decimal("0.9"), "open"),
        ),
        "partial",
    )


def test_priced_upstream_target_is_not_chased():
    decision = assess_multihop_admission(partial_path(), target_asset="BTC")
    assert decision.action == "NO_TRADE"
    assert decision.size_multiplier == 0


def test_open_downstream_target_can_continue_reduced():
    decision = assess_multihop_admission(partial_path(), target_asset="ETH")
    assert decision.action == "REDUCE"
    assert decision.size_multiplier == Decimal("0.35")


def test_broken_path_blocks_every_target():
    p = partial_path()
    broken = MultiHopPropagationAssessment(
        "BROKEN", p.origin_asset, p.target_asset, p.cumulative_beta, p.cumulative_confidence,
        p.open_hops, p.priced_hops, (("BTC", "ETH"),), Decimal("0"), p.hops, "broken",
    )
    decision = assess_multihop_admission(broken, target_asset="ETH")
    assert decision.action == "NO_TRADE"
