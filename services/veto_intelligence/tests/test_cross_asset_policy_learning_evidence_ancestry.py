from decimal import Decimal

from veto_intelligence.cross_asset_policy_learning_evidence_ancestry import EvidenceNode, assess_policy_learning_ancestry


def node(level, groups, adverse, prov):
    return EvidenceNode(level, level, groups, adverse, prov)


def test_no_local_evidence_means_zero_execution_even_with_good_ancestors():
    r = assess_policy_learning_ancestry([
        node("EXACT", 0, 0, "p0"),
        node("REGIME_PARENT", 30, 0, "p1"),
        node("VENUE_GLOBAL", 100, 0, "p2"),
    ])
    assert r.state == "LOCAL_ONLY"
    assert r.participation_multiplier == 0


def test_bad_exact_context_cannot_be_healed_by_good_parents():
    r = assess_policy_learning_ancestry([
        node("EXACT", 8, 6, "p0"),
        node("REGIME_PARENT", 40, 2, "p1"),
        node("SYMBOL_VENUE_PARENT", 100, 4, "p2"),
        node("VENUE_GLOBAL", 500, 10, "p3"),
    ])
    assert r.state == "RESTRICT"
    assert r.local_adverse_rate == Decimal("0.75")
    assert r.participation_multiplier == Decimal("0.50")


def test_ancestor_weights_decay_by_distance():
    r = assess_policy_learning_ancestry([
        node("EXACT", 4, 0, "p0"),
        node("REGIME_PARENT", 20, 20, "p1"),
        node("SYMBOL_VENUE_PARENT", 20, 20, "p2"),
        node("VENUE_GLOBAL", 20, 20, "p3"),
    ])
    assert r.borrowed_weight > 0
    assert r.ancestry_depth_used == 3
    assert r.effective_adverse_rate > 0


def test_borrowing_fades_to_zero_with_full_local_evidence():
    r = assess_policy_learning_ancestry([
        node("EXACT", 12, 1, "p0"),
        node("REGIME_PARENT", 100, 90, "p1"),
        node("SYMBOL_VENUE_PARENT", 100, 90, "p2"),
        node("VENUE_GLOBAL", 100, 90, "p3"),
    ])
    assert r.borrowed_weight == 0
    assert r.effective_adverse_rate == r.local_adverse_rate


def test_thin_local_history_stays_probation_even_with_good_ancestry():
    r = assess_policy_learning_ancestry([
        node("EXACT", 2, 0, "p0"),
        node("REGIME_PARENT", 30, 0, "p1"),
    ])
    assert r.state == "ANCESTRY_PROBATION"
    assert r.participation_multiplier == 0


def test_duplicate_ancestry_provenance_contaminates():
    r = assess_policy_learning_ancestry([
        node("EXACT", 4, 0, "same"),
        node("REGIME_PARENT", 30, 0, "same"),
    ])
    assert r.state == "CONTAMINATED"
    assert r.participation_multiplier == 0
