from veto_intelligence.multimodel_input_loader import veto_core_direction_score


def test_veto_core_long_and_short_map_to_bounded_direction() -> None:
    assert veto_core_direction_score(
        direction="long",
        score=80,
        candidate_decision="ENTER_LONG",
    ) == 0.8
    assert veto_core_direction_score(
        direction="short",
        score=65,
        candidate_decision="WAIT",
    ) == -0.65


def test_veto_is_not_reinterpreted_as_opposite_direction() -> None:
    assert veto_core_direction_score(
        direction="long",
        score=90,
        candidate_decision="VETO",
    ) is None


def test_invalid_direction_does_not_create_directional_evidence() -> None:
    assert veto_core_direction_score(
        direction="neutral",
        score=90,
        candidate_decision="WAIT",
    ) is None
