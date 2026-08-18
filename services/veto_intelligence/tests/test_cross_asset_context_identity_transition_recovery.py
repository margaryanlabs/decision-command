from veto_intelligence.cross_asset_context_identity_transition_recovery import TransitionRecoveryRecord, reconcile_identity_transition


def rec(journal, old, new, valid=True):
    return TransitionRecoveryRecord("t1", journal, old, new, "v1", "v2", "CTX", valid)


def test_applied_clean_transition_is_idempotent():
    r = reconcile_identity_transition(rec("APPLIED", "DEPRECATED", "ACTIVE"))
    assert r.state == "IDEMPOTENT"
    assert r.allow_runtime_use is True


def test_applied_journal_with_partial_states_requires_reconcile():
    r = reconcile_identity_transition(rec("APPLIED", "DEPRECATED", "RESEARCH"))
    assert r.state == "RECONCILE"
    assert r.allow_runtime_use is False


def test_no_journal_old_active_is_clean_pretransition_state():
    r = reconcile_identity_transition(rec(None, "ACTIVE", None))
    assert r.state == "CLEAN"
    assert r.allow_runtime_use is True


def test_terminal_states_without_journal_are_ambiguous():
    r = reconcile_identity_transition(rec(None, "DEPRECATED", "ACTIVE"))
    assert r.state == "RECONCILE"


def test_invalid_provenance_blocks_runtime():
    r = reconcile_identity_transition(rec("APPLIED", "DEPRECATED", "ACTIVE", False))
    assert r.state == "BLOCKED"
    assert r.allow_runtime_use is False
