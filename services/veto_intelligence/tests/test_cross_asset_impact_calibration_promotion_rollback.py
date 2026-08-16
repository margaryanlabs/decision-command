from decimal import Decimal

from veto_intelligence.cross_asset_impact_calibration_promotion_rollback import PostRestoreBatch, assess_calibration_promotion


def batches(n: int, windows: int, ratio: str = "1.05"):
    r = Decimal(ratio)
    return [PostRestoreBatch(f"b{i}", f"w{i % windows}", r, r, f"p{i}") for i in range(n)]


def test_too_few_batches_holds_at_zero():
    r = assess_calibration_promotion(batches(4, 2), upstream_participation_cap=Decimal("0.08"))
    assert r.state == "INSUFFICIENT"
    assert r.participation_cap == 0


def test_probation_caps_participation():
    r = assess_calibration_promotion(batches(10, 3), upstream_participation_cap=Decimal("0.08"))
    assert r.state == "PROBATION"
    assert r.participation_cap == Decimal("0.025")


def test_stable_post_restore_batches_keep_upstream_cap():
    r = assess_calibration_promotion(batches(24, 5), upstream_participation_cap=Decimal("0.06"))
    assert r.state == "STABLE"
    assert r.action == "KEEP"
    assert r.participation_cap == Decimal("0.06")


def test_material_divergence_rolls_back_to_shadow():
    xs = batches(12, 4)
    xs[-1] = PostRestoreBatch("b11", "w3", Decimal("1.7"), Decimal("1.8"), "p11")
    r = assess_calibration_promotion(xs, upstream_participation_cap=Decimal("0.08"))
    assert r.state == "ROLLBACK"
    assert r.action == "ROLLBACK_TO_SHADOW"
    assert r.participation_cap == Decimal("0.01")


def test_duplicate_provenance_blocks():
    xs = batches(10, 3)
    xs[1] = PostRestoreBatch("b1", "w1", Decimal("1.05"), Decimal("1.05"), xs[0].provenance_hash)
    r = assess_calibration_promotion(xs, upstream_participation_cap=Decimal("0.08"))
    assert r.state == "CONTAMINATED"
    assert r.action == "BLOCK"


def test_governor_never_increases_upstream_cap():
    r = assess_calibration_promotion(batches(24, 5), upstream_participation_cap=Decimal("0.005"))
    assert r.participation_cap == Decimal("0.005")
