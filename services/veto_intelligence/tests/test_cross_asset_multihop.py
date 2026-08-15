from decimal import Decimal

from veto_intelligence.cross_asset_multihop import PropagationHopInput, assess_multihop_path
from veto_intelligence.cross_asset_transmission import CrossAssetTransmissionProfile


def profile(source, target, beta="0.5", lag="2", confidence="0.9"):
    return CrossAssetTransmissionProfile(
        source, target, Decimal(beta), Decimal(lag), Decimal("1"), Decimal("0.25"), 40, Decimal(confidence)
    )


def test_upstream_priced_downstream_open_is_partial_not_fully_priced():
    result = assess_multihop_path([
        PropagationHopInput(profile("DXY", "BTC"), Decimal("20"), Decimal("9.5"), Decimal("2")),
        PropagationHopInput(profile("BTC", "ETH", beta="0.6"), Decimal("9.5"), Decimal("2"), Decimal("1")),
    ])
    assert result.state == "PARTIAL"
    assert ("DXY", "BTC") in result.priced_hops
    assert ("BTC", "ETH") in result.open_hops
    assert result.residual_size_multiplier > 0


def test_all_hops_already_priced_blocks_chase():
    result = assess_multihop_path([
        PropagationHopInput(profile("DXY", "BTC"), Decimal("20"), Decimal("10"), Decimal("2")),
        PropagationHopInput(profile("BTC", "ETH"), Decimal("10"), Decimal("5"), Decimal("2")),
    ])
    assert result.state == "FULLY_PRICED"
    assert result.residual_size_multiplier == 0


def test_broken_middle_hop_invalidates_downstream_path():
    result = assess_multihop_path([
        PropagationHopInput(profile("DXY", "BTC"), Decimal("20"), Decimal("5"), Decimal("1")),
        PropagationHopInput(profile("BTC", "ETH"), Decimal("5"), Decimal("1"), Decimal("10")),
        PropagationHopInput(profile("ETH", "SOL"), Decimal("1"), Decimal("0.1"), Decimal("1")),
    ])
    assert result.state == "BROKEN"
    assert ("BTC", "ETH") in result.blocked_hops
    assert result.residual_size_multiplier == 0


def test_low_cumulative_confidence_fails_closed():
    result = assess_multihop_path([
        PropagationHopInput(profile("DXY", "BTC", confidence="0.5"), Decimal("20"), Decimal("4"), Decimal("1")),
        PropagationHopInput(profile("BTC", "ETH", confidence="0.5"), Decimal("4"), Decimal("1"), Decimal("1")),
    ])
    assert result.state == "INSUFFICIENT"
    assert result.residual_size_multiplier == 0
