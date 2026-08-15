from decimal import Decimal

from veto_intelligence.cross_asset_propagation_shift import CrossAssetPropagationShift
from veto_intelligence.origin_aware_policy_gate import select_policy_families_for_origin


def shift(state="STABLE", trust="1"):
    return CrossAssetPropagationShift(state, "DXY", "DXY", Decimal("1"), Decimal("1"), Decimal(trust), "x")


def test_macro_origin_uses_macro_policy_family():
    d = select_policy_families_for_origin("MACRO", event_type="FOMC", propagation_shift=shift())
    assert d.action == "ALLOW"
    assert "MACRO_IMPULSE" in d.allowed_families
    assert "CRYPTO_MOMENTUM" not in d.allowed_families


def test_crypto_liquidation_origin_enables_liquidation_family():
    d = select_policy_families_for_origin("CRYPTO_NATIVE", event_type="LIQUIDATION_CASCADE", propagation_shift=shift())
    assert "LIQUIDATION" in d.allowed_families


def test_mixed_origin_never_gets_full_allocation():
    d = select_policy_families_for_origin("MIXED", event_type="FOMC", propagation_shift=shift())
    assert d.action == "REDUCE"
    assert d.allowed_families == ("SCALP",)
    assert d.size_multiplier <= Decimal("0.20")


def test_shifted_propagation_blocks_all_policy_families():
    d = select_policy_families_for_origin("MACRO", event_type="FOMC", propagation_shift=shift("SHIFTED", "0"))
    assert d.action == "NO_TRADE"
    assert d.allowed_families == ()
