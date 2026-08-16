from decimal import Decimal

from veto_intelligence.cross_asset_impact_recalibration_protocol import FreshImpactObservation, assess_fresh_recalibration


def obs(n: int, windows: int):
    return [FreshImpactObservation(f"o{i}", f"w{i % windows}", Decimal("1.25"), Decimal("1.4"), f"p{i}") for i in range(n)]


def test_sparse_fresh_evidence_is_shadow_only():
    r = assess_fresh_recalibration(obs(10, 2), upstream_participation_cap=Decimal("0.08"), holdout_passed=False)
    assert r.state == "SHADOW_REBUILD"
    assert r.action == "SHADOW_ONLY"
    assert r.participation_cap == Decimal("0.01")


def test_minimum_depth_enters_probation_not_full_restore():
    r = assess_fresh_recalibration(obs(40, 5), upstream_participation_cap=Decimal("0.08"), holdout_passed=True)
    assert r.state == "PROBATION"
    assert r.participation_cap == Decimal("0.025")


def test_full_fresh_evidence_and_holdout_restores():
    r = assess_fresh_recalibration(obs(90, 9), upstream_participation_cap=Decimal("0.08"), holdout_passed=True)
    assert r.state == "RESTORED"
    assert r.action == "RESTORE"
    assert r.participation_cap == Decimal("0.08")
    assert r.slippage_multiplier == Decimal("1.25")
    assert r.impact_multiplier == Decimal("1.4")


def test_missing_holdout_keeps_probation():
    r = assess_fresh_recalibration(obs(90, 9), upstream_participation_cap=Decimal("0.08"), holdout_passed=False)
    assert r.state == "PROBATION"


def test_duplicate_provenance_contaminates():
    xs = obs(35, 5)
    xs[1] = FreshImpactObservation("o1", "w1", Decimal("1.2"), Decimal("1.3"), xs[0].provenance_hash)
    r = assess_fresh_recalibration(xs, upstream_participation_cap=Decimal("0.08"), holdout_passed=True)
    assert r.state == "CONTAMINATED"
    assert r.participation_cap == 0


def test_recalibration_never_increases_upstream_cap():
    r = assess_fresh_recalibration(obs(40, 5), upstream_participation_cap=Decimal("0.005"), holdout_passed=True)
    assert r.participation_cap == Decimal("0.005")
