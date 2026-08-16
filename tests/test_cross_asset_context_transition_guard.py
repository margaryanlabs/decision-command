from veto_core.cross_asset_context_transition_guard import (
    ContextCandidate,
    TransitionAction,
    TransitionState,
    apply_transition_cap,
    assess_context_transition,
)


def test_stable_context_keeps_upstream_cap():
    result = assess_context_transition(
        [ContextCandidate("NORMAL|DEEP", 0.82), ContextCandidate("HIGH_VOL|THIN", 0.11)],
        provenance_valid=True,
    )
    assert result.state == TransitionState.STABLE
    assert result.action == TransitionAction.KEEP
    assert apply_transition_cap(0.03, result) == 0.03


def test_boundary_context_reduces_risk_only():
    result = assess_context_transition(
        [ContextCandidate("NORMAL|DEEP", 0.60), ContextCandidate("HIGH_VOL|THIN", 0.48)],
        provenance_valid=True,
    )
    assert result.state == TransitionState.BOUNDARY
    assert result.action == TransitionAction.REDUCE
    assert apply_transition_cap(0.04, result) == 0.004


def test_unstable_context_waits():
    result = assess_context_transition(
        [ContextCandidate("NORMAL|DEEP", 0.51), ContextCandidate("HIGH_VOL|THIN", 0.47)],
        provenance_valid=True,
    )
    assert result.state == TransitionState.UNSTABLE
    assert result.action == TransitionAction.WAIT
    assert apply_transition_cap(0.08, result) == 0.0


def test_invalid_provenance_blocks():
    result = assess_context_transition(
        [ContextCandidate("NORMAL|DEEP", 0.90), ContextCandidate("HIGH_VOL|THIN", 0.05)],
        provenance_valid=False,
    )
    assert result.state == TransitionState.CONTAMINATED
    assert result.action == TransitionAction.BLOCK
    assert apply_transition_cap(0.10, result) == 0.0


def test_duplicate_context_candidate_blocks():
    result = assess_context_transition(
        [ContextCandidate("NORMAL|DEEP", 0.70), ContextCandidate("NORMAL|DEEP", 0.20)],
        provenance_valid=True,
    )
    assert result.state == TransitionState.CONTAMINATED
    assert result.action == TransitionAction.BLOCK


def test_transition_layer_never_increases_risk():
    result = assess_context_transition(
        [ContextCandidate("NORMAL|DEEP", 0.80), ContextCandidate("HIGH_VOL|THIN", 0.10)],
        provenance_valid=True,
    )
    assert apply_transition_cap(0.017, result) <= 0.017
