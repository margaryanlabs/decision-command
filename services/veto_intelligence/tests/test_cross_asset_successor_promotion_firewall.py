from decimal import Decimal

from veto_intelligence.cross_asset_successor_promotion_firewall import (
    SuccessorPromotionEvidence,
    assess_successor_promotion_firewall,
)


def evidence(**overrides):
    data = dict(
        post_rebirth_paired_episodes=100,
        independent_periods=5,
        posterior_superiority=Decimal("0.97"),
        balance_passed=True,
        selection_bias_clear=True,
        censoring_passed=True,
        cross_stratum_robustness_passed=True,
        temporal_robustness_passed=True,
        relapse_free=True,
    )
    data.update(overrides)
    return SuccessorPromotionEvidence(**data)


def test_reborn_successor_stays_observe_until_post_rebirth_sample_matures():
    result = assess_successor_promotion_firewall(evidence(post_rebirth_paired_episodes=30))
    assert result.state == "OBSERVE"
    assert result.size_multiplier == Decimal("0.10")
    assert result.may_enter_standard_promotion_pipeline is False


def test_any_quality_gate_failure_keeps_successor_in_probation():
    result = assess_successor_promotion_firewall(evidence(censoring_passed=False))
    assert result.state == "OBSERVE"
    assert result.may_enter_standard_promotion_pipeline is False


def test_relapse_hard_locks_successor():
    result = assess_successor_promotion_firewall(evidence(relapse_free=False))
    assert result.state == "LOCKED"
    assert result.size_multiplier == 0


def test_successor_only_becomes_eligible_for_standard_shadow_pipeline():
    result = assess_successor_promotion_firewall(evidence())
    assert result.state == "ELIGIBLE_STANDARD_PIPELINE"
    assert result.size_multiplier == Decimal("0.10")
    assert result.may_enter_standard_promotion_pipeline is True
