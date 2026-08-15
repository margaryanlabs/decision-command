from decimal import Decimal

from veto_intelligence.cross_asset_research_saturation_guard import (
    ResearchSaturationEvidence,
    assess_research_saturation,
)


def ev(entropy="1", future="0.7", episodes=40, posterior="0.8", distance="0.05", allocation="0.04"):
    return ResearchSaturationEvidence(
        experiment_id="x",
        current_entropy=Decimal(entropy),
        expected_entropy_after_next_block=Decimal(future),
        expected_next_block_episodes=episodes,
        current_posterior_superiority=Decimal(posterior),
        decision_threshold_distance=Decimal(distance),
        current_allocation_multiplier=Decimal(allocation),
    )


def test_material_information_gain_keeps_research_running():
    d = assess_research_saturation(ev(future="0.6"))
    assert d.state == "CONTINUE"
    assert d.output_multiplier == Decimal("0.04")


def test_declining_information_gain_reduces_allocation():
    d = assess_research_saturation(ev(future="0.93"))
    assert d.state == "REDUCE"
    assert d.output_multiplier == Decimal("0.02")
    assert d.release_multiplier == Decimal("0.02")


def test_resolved_experiment_with_tiny_marginal_gain_is_saturated():
    d = assess_research_saturation(ev(future="0.98", posterior="0.98"))
    assert d.state == "SATURATED"
    assert d.output_multiplier == 0
    assert d.release_multiplier == Decimal("0.04")


def test_incomplete_saturation_evidence_fails_closed():
    d = assess_research_saturation(ev(entropy="0"))
    assert d.state == "INSUFFICIENT"
    assert d.output_multiplier == 0
