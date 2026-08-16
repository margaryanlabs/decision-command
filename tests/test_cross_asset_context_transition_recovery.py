from veto_core.cross_asset_context_transition_guard import TransitionState
from veto_core.cross_asset_context_transition_recovery import (
    TransitionRecoveryState,
    TransitionWindow,
    assess_transition_recovery,
)


def _window(i: int, *, state=TransitionState.STABLE, context="NORMAL|DEEP", prob=0.82, gap=0.30):
    return TransitionWindow(
        window_id=f"w{i}",
        state=state,
        top_context=context,
        top_probability=prob,
        probability_gap=gap,
        provenance_hash=f"p{i}",
    )


def test_requires_consecutive_stable_windows_before_restore():
    result = assess_transition_recovery([_window(1), _window(2)], required_stable_windows=3)
    assert result.state == TransitionRecoveryState.STABILIZING
    assert result.allow_risk_restore is False


def test_ready_after_three_decisive_same_context_windows():
    result = assess_transition_recovery([_window(1), _window(2), _window(3)])
    assert result.state == TransitionRecoveryState.READY
    assert result.allow_risk_restore is True
    assert result.target_context == "NORMAL|DEEP"


def test_context_flip_resets_recovery():
    result = assess_transition_recovery([
        _window(1),
        _window(2, context="HIGH_VOL|THIN"),
        _window(3),
    ])
    assert result.state == TransitionRecoveryState.STABILIZING
    assert result.allow_risk_restore is False


def test_weak_probability_gap_does_not_restore():
    result = assess_transition_recovery([
        _window(1), _window(2, gap=0.12), _window(3)
    ])
    assert result.state == TransitionRecoveryState.STABILIZING


def test_duplicate_provenance_blocks():
    rows = [_window(1), _window(2), _window(3)]
    rows[2] = TransitionWindow(
        window_id="w3",
        state=TransitionState.STABLE,
        top_context="NORMAL|DEEP",
        top_probability=0.82,
        probability_gap=0.30,
        provenance_hash="p2",
    )
    result = assess_transition_recovery(rows)
    assert result.state == TransitionRecoveryState.BLOCKED
    assert result.allow_risk_restore is False
