from decimal import Decimal

from veto_intelligence.sequential_edge_recovery import assess_sequential_recovery


def test_low_posterior_stays_quarantined():
    result = assess_sequential_recovery(posterior_alive=Decimal("0.4"), fresh_observations=100, holdout_passed=True)
    assert result.decision == "QUARANTINE"


def test_small_fresh_sample_stays_reduced():
    result = assess_sequential_recovery(posterior_alive=Decimal("0.9"), fresh_observations=10, holdout_passed=True)
    assert result.decision == "REDUCE"
    assert result.allocation_cap == Decimal("0.10")


def test_holdout_is_required_for_full_recovery():
    result = assess_sequential_recovery(posterior_alive=Decimal("0.9"), fresh_observations=80, holdout_passed=False)
    assert result.decision == "REDUCE"


def test_strong_posterior_and_holdout_restore_shadow_allocation():
    result = assess_sequential_recovery(posterior_alive=Decimal("0.9"), fresh_observations=80, holdout_passed=True)
    assert result.decision == "ALLOW"
    assert result.allocation_cap == Decimal("1")
