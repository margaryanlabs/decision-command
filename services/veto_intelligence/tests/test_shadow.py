from veto_intelligence.shadow import HORIZONS, score_forward_outcome


def test_shadow_horizons_include_longer_calibration_window():
    assert HORIZONS == {"5s": 5, "30s": 30, "5m": 300, "30m": 1800}


def test_long_direction_scores_positive_move_as_edge():
    signed, absolute, edge, correct = score_forward_outcome(100.0, 101.0, "long")
    assert round(signed, 4) == 100.0
    assert absolute == 100.0
    assert edge == 100.0
    assert correct is True


def test_short_direction_scores_down_move_as_positive_edge():
    signed, absolute, edge, correct = score_forward_outcome(100.0, 99.0, "short")
    assert round(signed, 4) == -100.0
    assert absolute == 100.0
    assert edge == 100.0
    assert correct is True


def test_neutral_signal_does_not_claim_directional_accuracy():
    signed, absolute, edge, correct = score_forward_outcome(100.0, 102.0, "neutral")
    assert signed == 200.0
    assert absolute == 200.0
    assert edge is None
    assert correct is None


def test_invalid_price_is_rejected():
    try:
        score_forward_outcome(0.0, 100.0, "long")
    except ValueError:
        pass
    else:
        raise AssertionError("zero entry price must be rejected")
