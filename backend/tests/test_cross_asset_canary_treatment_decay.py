from backend.app.veto.cross_asset_canary_treatment_decay import (
    PostTreatmentPoint,
    TreatmentPersistenceState,
    assess_treatment_persistence,
    persistence_allocation_cap,
)


def _p(t, edge, h=None, windows=2):
    return PostTreatmentPoint(t, edge, h or f"h-{t}", windows)


def test_persistent_effect_keeps_upstream_cap_only():
    a = assess_treatment_persistence([_p(1, 1.0), _p(2, .9), _p(5, .8), _p(10, .72)])
    assert a.state == TreatmentPersistenceState.PERSISTENT
    action, cap = persistence_allocation_cap(a, .03)
    assert action == "ADVANCE_OK"
    assert cap == .03


def test_fast_decay_is_transient_and_rolls_back():
    a = assess_treatment_persistence([_p(1, 1.0), _p(2, .6), _p(5, .2), _p(10, .1)])
    assert a.state == TreatmentPersistenceState.TRANSIENT
    assert persistence_allocation_cap(a, .05) == ("ROLLBACK", 0.0)


def test_reversal_rolls_back():
    a = assess_treatment_persistence([_p(1, 1.0), _p(2, .4), _p(5, -.1), _p(10, -.3)])
    assert a.state == TreatmentPersistenceState.REVERSING
    assert persistence_allocation_cap(a, .05) == ("ROLLBACK", 0.0)


def test_material_decay_holds_at_one_percent_maximum():
    a = assess_treatment_persistence([_p(1, 1.0), _p(2, .8), _p(5, .55), _p(10, .4)])
    assert a.state == TreatmentPersistenceState.DECAYING
    assert persistence_allocation_cap(a, .05) == ("HOLD", .01)
    assert persistence_allocation_cap(a, .005) == ("HOLD", .005)


def test_reused_provenance_is_contaminated():
    a = assess_treatment_persistence([_p(1, 1.0, "same"), _p(2, .9, "same"), _p(5, .8), _p(10, .7)])
    assert a.state == TreatmentPersistenceState.CONTAMINATED


def test_duplicate_event_time_is_contaminated():
    a = assess_treatment_persistence([_p(1, 1.0), _p(2, .9), _p(2, .8, "other"), _p(10, .7)])
    assert a.state == TreatmentPersistenceState.CONTAMINATED


def test_thin_independent_history_fails_closed():
    a = assess_treatment_persistence([
        _p(1, 1.0, windows=1), _p(2, .9, windows=1), _p(5, .8, windows=1), _p(10, .7, windows=1)
    ])
    assert a.state == TreatmentPersistenceState.INSUFFICIENT
    assert persistence_allocation_cap(a, .05) == ("BLOCK", 0.0)
