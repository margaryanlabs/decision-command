from veto_intelligence.calibration import classify_calibration, summarize_group, wilson_interval


def test_wilson_interval_is_conservative():
    low, high = wilson_interval(60, 100)
    assert low is not None and high is not None
    assert low < 0.60 < high
    assert low > 0.49


def test_small_sample_is_never_promoted():
    status, eligible = classify_calibration(n=29, direction="long", mean_edge_bps=20, wilson_low=.60, p10_edge_bps=-5)
    assert status == "INSUFFICIENT"
    assert eligible is False


def test_neutral_is_observed_only():
    status, eligible = classify_calibration(n=200, direction="neutral", mean_edge_bps=None, wilson_low=None, p10_edge_bps=None)
    assert status == "OBSERVED"
    assert eligible is False


def test_directional_group_can_become_eligible():
    row = summarize_group(
        action="SETUP_OBSERVABLE",
        direction="long",
        horizon="5m",
        edges=[10.0] * 70 + [-5.0] * 30,
        abs_moves=[10.0] * 70 + [5.0] * 30,
        correctness=[True] * 70 + [False] * 30,
    )
    assert row.n == 100
    assert row.hit_rate == .70
    assert row.mean_edge_bps > 0
    assert row.wilson_low is not None and row.wilson_low > .52
    assert row.status == "ELIGIBLE"
    assert row.eligible_for_review is True


def test_bad_tail_blocks_immediate_eligibility():
    status, eligible = classify_calibration(n=150, direction="short", mean_edge_bps=6, wilson_low=.60, p10_edge_bps=-45)
    assert status == "PROMISING"
    assert eligible is False
