from decimal import Decimal

from veto_intelligence.cross_asset_higher_order_promotion_firewall import (
    HigherOrderPromotionEvidence,
    assess_higher_order_promotion,
)


def evidence(**overrides):
    base = dict(
        paired_episodes=140,
        independent_windows=6,
        posterior_superiority=Decimal("0.97"),
        cross_slice_positive_fraction=Decimal("0.80"),
        temporal_pass=True,
        censoring_pass=True,
        balance_pass=True,
        relapse_free=True,
    )
    base.update(overrides)
    return HigherOrderPromotionEvidence(**base)


def test_complete_probation_only_returns_to_standard_shadow_pipeline():
    decision = assess_higher_order_promotion(evidence(), current_research_cap=Decimal("0.03"))
    assert decision.state == "ELIGIBLE_STANDARD_PIPELINE"
    assert decision.shadow_size_cap == Decimal("0.03")


def test_thin_post_bundle_sample_stays_observe():
    decision = assess_higher_order_promotion(
        evidence(paired_episodes=60), current_research_cap=Decimal("0.03")
    )
    assert decision.state == "OBSERVE"
    assert decision.shadow_size_cap == Decimal("0.03")


def test_probation_cannot_raise_upstream_cap():
    decision = assess_higher_order_promotion(evidence(), current_research_cap=Decimal("0.015"))
    assert decision.shadow_size_cap == Decimal("0.015")


def test_failed_robustness_remains_observe():
    decision = assess_higher_order_promotion(
        evidence(temporal_pass=False), current_research_cap=Decimal("0.03")
    )
    assert decision.state == "OBSERVE"


def test_relapse_locks_bundle_and_zeroes_allocation():
    decision = assess_higher_order_promotion(
        evidence(relapse_free=False), current_research_cap=Decimal("0.03")
    )
    assert decision.state == "LOCKED"
    assert decision.shadow_size_cap == 0
