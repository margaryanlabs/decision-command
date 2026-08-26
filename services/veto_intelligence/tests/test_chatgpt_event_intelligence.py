from veto_intelligence.chatgpt_event_intelligence import classify_event_posture


def test_high_confidence_event_can_create_veto_window():
    result = classify_event_posture(0.95, 0.20, 0.90)
    assert result["posture"] == "VETO_WINDOW"
    assert result["effective_event_risk"] >= 0.78


def test_missing_event_inputs_stay_unobserved():
    result = classify_event_posture(None, None, None)
    assert result["posture"] == "UNOBSERVED"
    assert result["event_risk"] is None


def test_low_confidence_does_not_upgrade_event_risk():
    result = classify_event_posture(0.90, None, 0.10)
    assert result["posture"] != "VETO_WINDOW"
