from decimal import Decimal

from veto_intelligence.cross_asset_admission import CrossAssetAdmissionDecision
from veto_intelligence.cross_asset_transmission import CrossAssetTransmissionAssessment
from veto_intelligence.cross_asset_transmission_gate import apply_transmission_gate


def transmission(state: str, size: str):
    return CrossAssetTransmissionAssessment(
        state,
        Decimal("10"),
        Decimal("3"),
        Decimal("0.3"),
        Decimal("2"),
        Decimal("2"),
        Decimal("0"),
        Decimal(size),
        state.lower(),
    )


def test_already_priced_overrides_base_allow():
    r = apply_transmission_gate(CrossAssetAdmissionDecision("ALLOW", Decimal("1"), "base"), transmission("ALREADY_PRICED", "0"))
    assert r.action == "NO_TRADE"
    assert r.size_multiplier == Decimal("0")


def test_early_caps_even_when_base_allows():
    r = apply_transmission_gate(CrossAssetAdmissionDecision("ALLOW", Decimal("1"), "base"), transmission("EARLY", "0.25"))
    assert r.action == "REDUCE"
    assert r.size_multiplier == Decimal("0.25")


def test_base_reduce_remains_reduce_and_uses_tighter_cap():
    r = apply_transmission_gate(CrossAssetAdmissionDecision("REDUCE", Decimal("0.20"), "base"), transmission("IN_WINDOW", "0.60"))
    assert r.action == "REDUCE"
    assert r.size_multiplier == Decimal("0.20")


def test_base_no_trade_cannot_be_rescued_by_timing():
    r = apply_transmission_gate(CrossAssetAdmissionDecision("NO_TRADE", Decimal("0"), "base"), transmission("IN_WINDOW", "0.80"))
    assert r.action == "NO_TRADE"
