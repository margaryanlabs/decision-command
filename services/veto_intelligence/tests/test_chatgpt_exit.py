from veto_intelligence.chatgpt_exit import exit_posture_from_admission


def test_hard_veto_forces_exit_review():
    posture = exit_posture_from_admission(
        original_direction="LONG",
        current_action="WAIT",
        hard_vetoes=["EVENT_RISK_WINDOW"],
        review_reasons=[],
    )
    assert posture == "EXIT_REVIEW"


def test_wait_maps_to_reduce_or_hold_review():
    posture = exit_posture_from_admission(
        original_direction="SHORT",
        current_action="WAIT",
        hard_vetoes=[],
        review_reasons=["EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE"],
    )
    assert posture == "REDUCE_OR_HOLD_REVIEW"


def test_same_direction_entry_maps_to_hold_review():
    posture = exit_posture_from_admission(
        original_direction="LONG",
        current_action="ENTER_LONG",
        hard_vetoes=[],
        review_reasons=[],
    )
    assert posture == "HOLD_REVIEW"


def test_opposite_direction_maps_to_exit_review():
    posture = exit_posture_from_admission(
        original_direction="LONG",
        current_action="ENTER_SHORT",
        hard_vetoes=[],
        review_reasons=[],
    )
    assert posture == "EXIT_REVIEW"
