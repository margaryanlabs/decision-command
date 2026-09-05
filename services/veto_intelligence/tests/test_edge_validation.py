from veto_intelligence.edge_validation import ReplayObservation, validate_edge

def test_validation_scores_enter_and_veto_quality():
    report = validate_edge([
        ReplayObservation("ENTER_LONG", 18, 82, 0.8, 2, "TREND"),
        ReplayObservation("ENTER_SHORT", -14, 79, 0.76, 2, "HIGH_VOL"),
        ReplayObservation("ENTER_SHORT", 5, 66, 0.58, 2, "RANGE"),
        ReplayObservation("VETO", -30, 25, 0.2, 0, "EVENT", candidate_direction="long"),
        ReplayObservation("VETO", 8, 40, 0.3, 0, "RANGE", candidate_direction="long"),
        ReplayObservation("WAIT", 4, 55, 0.45),
    ])
    assert report.enter.n == 3
    assert report.enter.expectancy_bps is not None and report.enter.expectancy_bps > 0
    assert report.veto_loss_avoidance_rate == 0.5
    assert report.false_veto_rate == 0.5
    assert report.max_drawdown_bps == 7.0
    assert "TREND" in report.regime_breakdown

def test_validation_handles_wait_only():
    report = validate_edge([ReplayObservation("WAIT", 3, 50, 0.4)])
    assert report.enter.n == 0
    assert report.profit_factor is None
    assert report.confidence_calibration_error is None
