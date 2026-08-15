from decimal import Decimal

from veto_intelligence.cross_asset_residual_distribution import ResidualMoveDistribution
from veto_intelligence.cross_asset_slice_recovery import assess_slice_recovery


def dist(n, p50, cont="0.70", rev="0.10", conf="0.80"):
    p50 = Decimal(p50)
    return ResidualMoveDistribution(
        "BTC", "ETH", n, p50 - Decimal("2"), p50, p50 + Decimal("3"), p50,
        Decimal(cont), Decimal(rev), Decimal("2"), Decimal(conf)
    )


def test_few_good_observations_do_not_restore_slice():
    d = assess_slice_recovery(dist(100, "6"), dist(8, "7"), posterior_alive=Decimal("0.95"), holdout_passed=True)
    assert d.state == "INSUFFICIENT"
    assert d.size_multiplier == 0


def test_low_posterior_keeps_quarantine():
    d = assess_slice_recovery(dist(100, "6"), dist(25, "5"), posterior_alive=Decimal("0.40"), holdout_passed=False)
    assert d.state == "QUARANTINED"


def test_medium_fresh_sample_only_watch():
    d = assess_slice_recovery(dist(100, "6"), dist(25, "5"), posterior_alive=Decimal("0.75"), holdout_passed=False)
    assert d.state == "WATCH"
    assert d.size_multiplier == Decimal("0.10")


def test_strong_recovery_without_holdout_stays_recovering():
    d = assess_slice_recovery(dist(100, "6"), dist(50, "5"), posterior_alive=Decimal("0.90"), holdout_passed=False)
    assert d.state == "RECOVERING"
    assert d.size_multiplier == Decimal("0.25")


def test_restore_requires_all_conditions():
    d = assess_slice_recovery(dist(100, "6"), dist(55, "5.2", rev="0.12"), posterior_alive=Decimal("0.90"), holdout_passed=True)
    assert d.state == "RESTORED"
    assert d.size_multiplier == 1
