from decimal import Decimal

from veto_intelligence.cross_asset_ancestry_conflict import EvidenceLevel, assess_ancestry_conflict


def level(name, rate, conf="0.9", prov=None):
    return EvidenceLevel(name, Decimal(rate), Decimal(conf), prov or f"p-{name}")


def test_aligned_ancestry_allows_borrowing():
    r = assess_ancestry_conflict([
        level("EXACT", "0.22"),
        level("REGIME_PARENT", "0.25"),
        level("VENUE_GLOBAL", "0.20"),
    ])
    assert r.state == "ALIGNED"
    assert r.borrowing_allowed is True
    assert r.confidence_multiplier == Decimal("1")


def test_moderate_disagreement_is_watch_and_local_only():
    r = assess_ancestry_conflict([
        level("EXACT", "0.20"),
        level("REGIME_PARENT", "0.43"),
        level("VENUE_GLOBAL", "0.25"),
    ])
    assert r.state == "WATCH"
    assert r.borrowing_allowed is False
    assert r.confidence_multiplier < 1


def test_material_exact_global_conflict_disables_borrowing():
    r = assess_ancestry_conflict([
        level("EXACT", "0.75", "0.95"),
        level("REGIME_PARENT", "0.30", "0.95"),
        level("VENUE_GLOBAL", "0.10", "0.95"),
    ])
    assert r.state == "CONFLICT"
    assert r.borrowing_allowed is False
    assert r.confidence_multiplier == Decimal("0.35")


def test_duplicate_provenance_contaminates():
    r = assess_ancestry_conflict([
        level("EXACT", "0.2", prov="same"),
        level("REGIME_PARENT", "0.25", prov="same"),
    ])
    assert r.state == "CONTAMINATED"
    assert r.borrowing_allowed is False


def test_single_level_is_insufficient():
    r = assess_ancestry_conflict([level("EXACT", "0.2")])
    assert r.state == "INSUFFICIENT"
    assert r.borrowing_allowed is False
