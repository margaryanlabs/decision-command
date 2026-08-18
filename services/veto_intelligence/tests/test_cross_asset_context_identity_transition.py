from veto_intelligence.cross_asset_context_identity_transition import IdentityTransitionRequest, IdentityTransitionSnapshot, assess_identity_transition


def req(key="t1"):
    return IdentityTransitionRequest(key, "BTC|BINANCE|FOMC|THIN|US", "v1", "v2", "RECLASSIFY", "prov")


def test_ready_transition_requires_old_active_and_new_not_active():
    r = assess_identity_transition(req(), IdentityTransitionSnapshot("ACTIVE", None, None))
    assert r.state == "READY"
    assert r.action == "APPLY_TRANSACTION"


def test_committed_transition_is_idempotent():
    r = assess_identity_transition(req(), IdentityTransitionSnapshot("DEPRECATED", "ACTIVE", "t1"))
    assert r.state == "IDEMPOTENT"
    assert r.action == "NOOP"


def test_same_key_partial_state_requires_reconciliation():
    r = assess_identity_transition(req(), IdentityTransitionSnapshot("DEPRECATED", "RESEARCH", "t1"))
    assert r.state == "RECONCILE"


def test_terminal_states_without_journal_require_reconciliation():
    r = assess_identity_transition(req(), IdentityTransitionSnapshot("DEPRECATED", "ACTIVE", None))
    assert r.state == "RECONCILE"


def test_conflicting_transition_key_blocks():
    r = assess_identity_transition(req("t2"), IdentityTransitionSnapshot("DEPRECATED", "ACTIVE", "t1"))
    assert r.state == "BLOCKED"


def test_new_identity_cannot_equal_old():
    bad = IdentityTransitionRequest("t1", "CTX", "v1", "v1", "RECLASSIFY", "prov")
    assert assess_identity_transition(bad, IdentityTransitionSnapshot("ACTIVE", None, None)).state == "BLOCKED"
