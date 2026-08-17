from decimal import Decimal

from veto_intelligence.cross_asset_structural_heterogeneity import ConflictObservation, assess_structural_heterogeneity


def obs(states, gaps=None):
    gaps = gaps or ["0.10"] * len(states)
    return [ConflictObservation(f"o{i}", f"w{i}", s, Decimal(gaps[i]), Decimal(gaps[i]), f"p{i}") for i, s in enumerate(states)]


def test_aligned_history_allows_borrowing():
    r = assess_structural_heterogeneity(obs(["ALIGNED"] * 6))
    assert r.state == "ALIGNED"
    assert r.borrowing_allowed is True


def test_persistent_conflict_forces_local_only():
    r = assess_structural_heterogeneity(obs(["WATCH", "CONFLICT", "WATCH", "CONFLICT", "ALIGNED", "WATCH"], ["0.20", "0.25", "0.22", "0.30", "0.10", "0.28"]))
    assert r.state == "PERSISTENT_CONFLICT"
    assert r.action == "LOCAL_ONLY"
    assert r.borrowing_allowed is False


def test_structural_regime_requires_reclassification():
    r = assess_structural_heterogeneity(obs(["CONFLICT", "CONFLICT", "WATCH", "CONFLICT", "CONFLICT", "CONFLICT"], ["0.40", "0.45", "0.38", "0.42", "0.50", "0.41"]))
    assert r.state == "STRUCTURAL_REGIME"
    assert r.action == "RECLASSIFY_REQUIRED"
    assert r.borrowing_allowed is False


def test_thin_history_holds():
    r = assess_structural_heterogeneity(obs(["CONFLICT", "CONFLICT", "ALIGNED"]))
    assert r.state == "INSUFFICIENT"
    assert r.action == "HOLD"


def test_duplicate_provenance_contaminates():
    xs = obs(["ALIGNED"] * 6)
    xs[1] = ConflictObservation("o1", "w1", "ALIGNED", Decimal("0.1"), Decimal("0.1"), xs[0].provenance_hash)
    r = assess_structural_heterogeneity(xs)
    assert r.state == "CONTAMINATED"
    assert r.action == "BLOCK"
