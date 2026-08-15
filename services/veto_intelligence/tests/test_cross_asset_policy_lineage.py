from decimal import Decimal

from veto_intelligence.cross_asset_policy_lineage import (
    assess_mutation_distance,
    build_policy_fingerprint,
)


def fp(lineage, *, entry=("breakout",), regime=("trend",), sizing=("vol_target",), leverage=("dynamic",), stop=("atr_stop",), target=("rr_target",), execution=("maker_if_possible",), params=None):
    return build_policy_fingerprint(
        lineage,
        entry_logic=entry,
        regime_filters=regime,
        sizing_rules=sizing,
        leverage_rules=leverage,
        stop_rules=stop,
        target_rules=target,
        execution_rules=execution,
        parameters=params or {"stop_atr": Decimal("1.5"), "target_rr": Decimal("2.0")},
    )


def test_renamed_policy_is_identical():
    retired = fp("v1")
    candidate = fp("v2")
    out = assess_mutation_distance(retired, candidate)
    assert out.state == "IDENTICAL"
    assert out.rebirth_allowed is False


def test_tiny_parameter_tweak_is_cosmetic():
    retired = fp("v1")
    candidate = fp("v2", params={"stop_atr": Decimal("1.55"), "target_rr": Decimal("2.0")})
    out = assess_mutation_distance(retired, candidate)
    assert out.state == "COSMETIC"
    assert out.rebirth_allowed is False


def test_large_parameter_move_can_enter_research_even_without_structural_change():
    retired = fp("v1")
    candidate = fp("v2", params={"stop_atr": Decimal("3.0"), "target_rr": Decimal("4.5")})
    out = assess_mutation_distance(retired, candidate)
    assert out.state == "MATERIAL"
    assert out.rebirth_allowed is True


def test_single_small_structural_change_is_cosmetic():
    retired = fp("v1")
    candidate = fp("v2", execution=("maker_if_possible", "post_only"))
    out = assess_mutation_distance(retired, candidate)
    assert out.state == "COSMETIC"
    assert out.rebirth_allowed is False


def test_multi_dimension_policy_rewrite_is_material_or_distinct():
    retired = fp("v1")
    candidate = fp(
        "v2",
        entry=("orderflow_imbalance", "liquidation_reversal"),
        regime=("high_vol", "liquidation_cascade"),
        sizing=("depth_capped", "tail_risk_scaled"),
        stop=("microstructure_stop",),
        target=("dynamic_residual_target",),
        execution=("ioc_if_shock", "venue_ranked"),
        params={"stop_atr": Decimal("0.7"), "target_rr": Decimal("1.2"), "depth_cap": Decimal("0.25")},
    )
    out = assess_mutation_distance(retired, candidate)
    assert out.state in {"MATERIAL", "DISTINCT"}
    assert out.rebirth_allowed is True
    assert len(out.changed_dimensions) >= 2
