from app.services.cross_asset_canary_event_study import (
    EventStudyPoint,
    EventStudyState,
    assess_event_study_placebo,
    event_study_allows_advance,
)


def p(t: int, edge: float, windows: int = 4, suffix: str = "x") -> EventStudyPoint:
    return EventStudyPoint(t, edge, windows, f"prov-{t}-{suffix}")


def test_pass_when_pre_placebos_are_small_and_post_effect_is_material():
    result = assess_event_study_placebo([p(-3, 0.05), p(-2, -0.08), p(-1, 0.04), p(1, 0.85), p(2, 0.95)])
    assert result.state is EventStudyState.PASS
    assert event_study_allows_advance(result.state)


def test_fail_when_effect_exists_before_rollout():
    result = assess_event_study_placebo([p(-2, 0.62), p(-1, 0.58), p(1, 0.75)])
    assert result.state is EventStudyState.FAIL
    assert not event_study_allows_advance(result.state)


def test_watch_for_nontrivial_pre_effect():
    result = assess_event_study_placebo([p(-2, 0.22), p(-1, 0.12), p(1, 0.90)])
    assert result.state is EventStudyState.WATCH


def test_fail_closed_on_duplicate_event_time():
    result = assess_event_study_placebo([p(-1, 0.0, suffix="a"), p(-1, 0.0, suffix="b"), p(1, 0.8)])
    assert result.state is EventStudyState.CONTAMINATED


def test_fail_closed_on_reused_provenance():
    shared = "same"
    points = [
        EventStudyPoint(-2, 0.0, 4, shared),
        EventStudyPoint(-1, 0.0, 4, "other"),
        EventStudyPoint(1, 0.8, 4, shared),
    ]
    assert assess_event_study_placebo(points).state is EventStudyState.CONTAMINATED


def test_insufficient_when_not_enough_pre_periods():
    result = assess_event_study_placebo([p(-1, 0.0), p(1, 0.8)])
    assert result.state is EventStudyState.INSUFFICIENT
