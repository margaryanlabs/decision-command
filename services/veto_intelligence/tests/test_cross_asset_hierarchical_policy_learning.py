from decimal import Decimal
from veto_intelligence.cross_asset_hierarchical_policy_learning import ContextEvidence, assess_hierarchical_learning

LOCAL = "BTC|BINANCE|FOMC|THIN|US"
PARENT = "BTC|BINANCE|HIGH_VOL|*|US"

def ev(prefix, n, ctx, adverse=False):
    return [ContextEvidence(ctx, f"{prefix}-{i}", adverse, f"p-{prefix}-{i}") for i in range(n)]


def test_parent_only_never_authorizes_execution():
    r = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=[], parent=ev("p", 20, PARENT, False))
    assert r.state == "PRIOR_ONLY"
    assert r.participation_multiplier == 0


def test_small_local_history_is_still_restricted():
    r = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=ev("l", 2, LOCAL, False), parent=ev("p", 20, PARENT, False))
    assert r.state == "BORROWED_RESTRICTED"
    assert r.participation_multiplier == 0


def test_parent_prior_allows_only_bounded_probation_with_some_local_evidence():
    r = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=ev("l", 4, LOCAL, False), parent=ev("p", 20, PARENT, False))
    assert r.state == "LOCAL_PROBATION"
    assert r.participation_multiplier <= Decimal("0.50")
    assert r.borrowed_weight <= Decimal("0.25")


def test_good_parent_cannot_hide_bad_local_context():
    local = ev("l", 8, LOCAL, True)
    parent = ev("p", 30, PARENT, False)
    r = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=local, parent=parent)
    assert r.participation_multiplier == Decimal("0.50")


def test_borrow_weight_shrinks_as_local_evidence_grows():
    parent = ev("p", 30, PARENT, False)
    a = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=ev("a", 8, LOCAL, False), parent=parent)
    b = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=ev("b", 32, LOCAL, False), parent=parent)
    assert b.borrowed_weight < a.borrowed_weight


def test_context_leakage_is_contaminated():
    local = ev("l", 3, "ETH|OKX|NORMAL|DEEP|US", False)
    r = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=local, parent=ev("p", 20, PARENT, False))
    assert r.state == "CONTAMINATED"
    assert r.participation_multiplier == 0


def test_duplicate_provenance_is_contaminated():
    local = ev("l", 3, LOCAL, False)
    parent = ev("p", 20, PARENT, False)
    parent[0] = ContextEvidence(PARENT, parent[0].group_id, False, local[0].provenance_hash)
    r = assess_hierarchical_learning(local_context_key=LOCAL, parent_context_key=PARENT, local=local, parent=parent)
    assert r.state == "CONTAMINATED"
