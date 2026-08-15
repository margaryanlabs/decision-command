from decimal import Decimal

from veto_intelligence.cross_asset_sequential_testing import (
    SequentialExperimentPlan,
    SequentialLook,
    assess_sequential_testing,
)
from veto_intelligence.cross_asset_sequential_promotion_gate import assess_sequential_promotion


def plan():
    return SequentialExperimentPlan(
        experiment_id="exp-1",
        planned_sample_looks=(40, 80, 120),
        family_alpha=Decimal("0.03"),
        min_effect_bps=Decimal("1.0"),
        min_samples_for_decision=40,
    )


def test_unscheduled_optional_peek_is_invalid():
    p = plan()
    a = assess_sequential_testing(
        p,
        [SequentialLook(50, Decimal("0.001"), Decimal("2.0"))],
        supplied_registration_hash=p.registration_hash(),
    )
    assert a.state == "INVALID"


def test_plan_mutation_after_registration_is_invalid():
    p = plan()
    a = assess_sequential_testing(
        p,
        [SequentialLook(40, Decimal("0.50"), Decimal("0.2"))],
        supplied_registration_hash="tampered",
    )
    assert a.state == "INVALID"


def test_early_boundary_crossing_is_confirmation_only():
    p = plan()
    a = assess_sequential_testing(
        p,
        [SequentialLook(40, Decimal("0.005"), Decimal("2.0"))],
        supplied_registration_hash=p.registration_hash(),
    )
    assert a.state == "PASS"
    assert a.early_stop is True
    decision = assess_sequential_promotion(a, upstream_size_cap=Decimal("0.10"))
    assert decision.state == "CONFIRM_ONLY"
    assert decision.size_multiplier == Decimal("0.02")
    assert decision.may_enter_standard_shadow_governance is False


def test_final_look_crossing_may_enter_standard_shadow_governance():
    p = plan()
    a = assess_sequential_testing(
        p,
        [
            SequentialLook(40, Decimal("0.20"), Decimal("0.5")),
            SequentialLook(80, Decimal("0.08"), Decimal("0.8")),
            SequentialLook(120, Decimal("0.005"), Decimal("1.5")),
        ],
        supplied_registration_hash=p.registration_hash(),
    )
    assert a.state == "PASS"
    assert a.early_stop is False
    decision = assess_sequential_promotion(a, upstream_size_cap=Decimal("0.03"))
    assert decision.state == "STANDARD_SHADOW"
    assert decision.size_multiplier == Decimal("0.03")
    assert decision.may_enter_standard_shadow_governance is True


def test_all_looks_without_boundary_are_exhausted_and_blocked():
    p = plan()
    a = assess_sequential_testing(
        p,
        [
            SequentialLook(40, Decimal("0.20"), Decimal("0.2")),
            SequentialLook(80, Decimal("0.10"), Decimal("0.4")),
            SequentialLook(120, Decimal("0.08"), Decimal("0.7")),
        ],
        supplied_registration_hash=p.registration_hash(),
    )
    assert a.state == "EXHAUSTED"
    decision = assess_sequential_promotion(a, upstream_size_cap=Decimal("0.10"))
    assert decision.state == "BLOCK"
    assert decision.size_multiplier == 0


def test_skipping_prior_scheduled_look_is_invalid():
    p = plan()
    a = assess_sequential_testing(
        p,
        [SequentialLook(80, Decimal("0.001"), Decimal("2.0"))],
        supplied_registration_hash=p.registration_hash(),
    )
    assert a.state == "INVALID"
