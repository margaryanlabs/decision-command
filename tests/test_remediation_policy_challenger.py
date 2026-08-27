from services.veto_intelligence.veto_intelligence.remediation_policy_challenger import PolicyArm, compare_policy_arms


def arm(playbook: str, n: int, eff: float, reg: float, recovery: float) -> PolicyArm:
    return PolicyArm(playbook, n, eff, reg, recovery)


def test_small_samples_never_promote():
    result = compare_policy_arms(arm("A", 29, .70, .08, 72), arm("B", 50, .90, .04, 40))
    assert result.status == "INSUFFICIENT"


def test_material_better_challenger_requires_review_not_auto_promotion():
    result = compare_policy_arms(arm("A", 50, .70, .08, 72), arm("B", 50, .80, .07, 52))
    assert result.status == "PROMOTION_REVIEW"


def test_regression_worsening_rejects_even_if_effectiveness_is_higher():
    result = compare_policy_arms(arm("A", 60, .70, .05, 72), arm("B", 60, .82, .10, 50))
    assert result.status == "REJECT_CHALLENGER"


def test_faster_recovery_without_effectiveness_uplift_stays_shadow():
    result = compare_policy_arms(arm("A", 60, .75, .05, 80), arm("B", 60, .77, .04, 60))
    assert result.status == "CONTINUE_SHADOW"


def test_no_material_advantage():
    result = compare_policy_arms(arm("A", 60, .75, .05, 72), arm("B", 60, .76, .05, 70))
    assert result.status == "NO_ADVANTAGE"
